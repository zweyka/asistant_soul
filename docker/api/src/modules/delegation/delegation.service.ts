import { Injectable, Logger, BadRequestException, OnModuleInit } from '@nestjs/common';
import { AgentsService } from '../agents/agents.service';
import { RuntimeService } from '../runtime/runtime.service';
import { HistoryService } from '../history/history.service';
import { ToolsService, ToolExecutionContext } from '../tools/tools.service';

export interface DelegateTaskInput {
  tenantId: string;
  managerRunId: string;
  conversationId: string;
  supervisorAgent: { id: string; slug: string };
  targetAgentSlug: string;
  goal: string;
  context?: Record<string, any>;
  constraints?: string[];
  expectedFormat?: string;
}

export interface DelegateTaskResult {
  runId: string;
  agentSlug: string;
  result: string;
  tokensUsed: number;
  costUsd: number;
}

export interface SupervisorCycleInput {
  tenantId: string;
  conversationId: string;
  supervisorAgentSlug: string;
  userGoal: string;
}

/**
 * DelegationService — управление мультиагентным взаимодействием.
 *
 * Паттерн Supervisor/Worker:
 * 1. Менеджер (supervisor) получает задачу от пользователя
 * 2. Анализирует и разбивает на подзадачи
 * 3. Делегирует каждую подзадачу профильному воркеру
 * 4. Собирает результаты
 * 5. При необходимости — отправляет ревизию воркерам
 * 6. Готовит финальный ответ
 *
 * Все взаимодействия между агентами сохраняются с visibility='internal'
 * и доступны в истории диалога для отладки.
 */
@Injectable()
export class DelegationService {
  private readonly logger = new Logger(DelegationService.name);

  constructor(
    private readonly agentsService: AgentsService,
    private readonly runtimeService: RuntimeService,
    private readonly historyService: HistoryService,
    private readonly toolsService: ToolsService,
  ) {}

  onModuleInit() {
    this.toolsService.registerLocalExecutor(
      'delegate_to_agent',
      async (input, ctx) => this.handleDelegateTool(input, ctx),
    );
    this.toolsService.registerLocalExecutor(
      'request_revision',
      async (input, ctx) => this.handleRevisionTool(input, ctx),
    );
  }

  /**
   * Делегирует задачу конкретному агенту-воркеру.
   * Воркер выполняется в контексте того же диалога,
   * но его ответы имеют visibility='internal'.
   */
  async delegateTask(input: DelegateTaskInput): Promise<DelegateTaskResult> {
    const { tenantId, conversationId, supervisorAgent, targetAgentSlug, goal, context } = input;

    // Проверяем что менеджер имеет право делегировать этому агенту
    const supervisorDef = await this.agentsService.findOne(tenantId, supervisorAgent.id);
    const allowed = supervisorDef.collaborationPolicy?.canDelegateTo || [];

    if (!allowed.includes(targetAgentSlug)) {
      throw new BadRequestException(
        `Агент "${supervisorAgent.slug}" не может делегировать задачу "${targetAgentSlug}". ` +
          `Разрешённые воркеры: ${allowed.join(', ')}`,
      );
    }

    this.logger.log(
      `Делегирование: ${supervisorAgent.slug} → ${targetAgentSlug} | goal: "${goal.slice(0, 80)}..."`,
    );

    // Логируем делегирование как internal сообщение
    await this.historyService.addMessage({
      conversationId,
      senderType: 'agent',
      senderId: supervisorAgent.id,
      senderName: supervisorAgent.slug,
      content: `[DELEGATION → ${targetAgentSlug}] ${goal}`,
      visibility: 'internal',
      runId: input.managerRunId,
      metadata: { type: 'delegation', targetAgent: targetAgentSlug, context },
    });

    // Формируем задачу для воркера
    const taskMessage = this.buildTaskMessage(goal, context, input.constraints, input.expectedFormat);

    // Запускаем воркера
    const result = await this.runtimeService.run({
      tenantId,
      agentSlug: targetAgentSlug,
      conversationId,
      userMessage: taskMessage,
      parentRunId: input.managerRunId,
      taskContext: context,
    });

    return {
      runId: result.runId,
      agentSlug: targetAgentSlug,
      result: result.result,
      tokensUsed: result.tokensUsed,
      costUsd: result.costUsd,
    };
  }

  /**
   * Запрашивает ревизию у воркера (при неудовлетворительном результате).
   */
  async requestRevision(
    tenantId: string,
    conversationId: string,
    managerRunId: string,
    targetAgentSlug: string,
    previousResult: string,
    feedback: string,
    supervisorAgentId: string,
  ): Promise<DelegateTaskResult> {
    const revisionMessage = [
      'Предыдущий результат:',
      '---',
      previousResult,
      '---',
      'Замечания и требуемые изменения:',
      feedback,
      '---',
      'Пожалуйста, исправь результат с учётом замечаний.',
    ].join('\n\n');

    await this.historyService.addMessage({
      conversationId,
      senderType: 'agent',
      senderId: supervisorAgentId,
      content: `[REVISION REQUEST → ${targetAgentSlug}] ${feedback}`,
      visibility: 'internal',
      runId: managerRunId,
      metadata: { type: 'revision_request', targetAgent: targetAgentSlug },
    });

    const result = await this.runtimeService.run({
      tenantId,
      agentSlug: targetAgentSlug,
      conversationId,
      userMessage: revisionMessage,
      parentRunId: managerRunId,
    });

    return {
      runId: result.runId,
      agentSlug: targetAgentSlug,
      result: result.result,
      tokensUsed: result.tokensUsed,
      costUsd: result.costUsd,
    };
  }

  /**
   * Регистрирует встроенные delegation tools в ToolsService.
   * Вызывается при инициализации модуля.
   *
   * delegate_to_agent — менеджер вызывает для делегирования
   * request_revision — менеджер вызывает для запроса ревизии
   */
  getDelegationToolDefinitions() {
    return [
      {
        name: 'delegate_to_agent',
        description:
          'Делегировать задачу профильному агенту-специалисту (дизайнер, копирайтер, и т.д.)',
        inputSchema: {
          type: 'object',
          required: ['targetAgentSlug', 'goal'],
          properties: {
            targetAgentSlug: {
              type: 'string',
              description: 'Slug агента-исполнителя',
            },
            goal: {
              type: 'string',
              description: 'Чёткое описание задачи для агента',
            },
            context: {
              type: 'object',
              description: 'Дополнительный контекст (бриф, ограничения, стиль)',
            },
            expectedFormat: {
              type: 'string',
              description: 'Ожидаемый формат ответа',
            },
          },
        },
      },
      {
        name: 'request_revision',
        description: 'Запросить доработку/исправление у агента-исполнителя',
        inputSchema: {
          type: 'object',
          required: ['targetAgentSlug', 'previousResult', 'feedback'],
          properties: {
            targetAgentSlug: { type: 'string' },
            previousResult: { type: 'string', description: 'Предыдущий результат агента' },
            feedback: { type: 'string', description: 'Замечания и требуемые изменения' },
          },
        },
      },
    ];
  }

  private buildTaskMessage(
    goal: string,
    context?: Record<string, any>,
    constraints?: string[],
    expectedFormat?: string,
  ): string {
    let message = `## Задача\n${goal}`;

    if (context && Object.keys(context).length > 0) {
      message += `\n\n## Контекст\n${JSON.stringify(context, null, 2)}`;
    }

    if (constraints && constraints.length > 0) {
      message += `\n\n## Ограничения\n${constraints.map((c) => `- ${c}`).join('\n')}`;
    }

    if (expectedFormat) {
      message += `\n\n## Ожидаемый формат ответа\n${expectedFormat}`;
    }

    return message;
  }

  private async handleDelegateTool(input: any, ctx: ToolExecutionContext) {
    const managerRun = await this.historyService.getRun(ctx.runId);
    const supervisor = await this.agentsService.findOne(ctx.tenantId, ctx.agentId);
    const delegated = await this.delegateTask({
      tenantId: ctx.tenantId,
      managerRunId: ctx.runId,
      conversationId: managerRun.conversationId,
      supervisorAgent: { id: supervisor.id, slug: supervisor.slug },
      targetAgentSlug: input.targetAgentSlug,
      goal: input.goal,
      context: input.context,
      constraints: input.constraints,
      expectedFormat: input.expectedFormat,
    });

    return {
      result: delegated.result,
      agentSlug: delegated.agentSlug,
      runId: delegated.runId,
    };
  }

  private async handleRevisionTool(input: any, ctx: ToolExecutionContext) {
    const managerRun = await this.historyService.getRun(ctx.runId);
    const result = await this.requestRevision(
      ctx.tenantId,
      managerRun.conversationId,
      ctx.runId,
      input.targetAgentSlug,
      input.previousResult,
      input.feedback,
      ctx.agentId,
    );

    return {
      result: result.result,
      agentSlug: result.agentSlug,
      runId: result.runId,
    };
  }
}
