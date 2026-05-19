import { Injectable, Logger } from '@nestjs/common';
import { trace, SpanStatusCode } from '@opentelemetry/api';
import { AgentsService } from '../agents/agents.service';
import { LlmService } from '../llm/llm.service';
import { ToolsService } from '../tools/tools.service';
import { PolicyService } from '../policy/policy.service';
import { BudgetService } from '../budget/budget.service';
import { HistoryService } from '../history/history.service';
import { ObservabilityService } from '../observability/observability.service';
import { KnowledgeService } from '../knowledge/knowledge.service';
import { LlmMessage, calculateCost } from '../llm/dto/llm.dto';
import { resolveDegradedModel } from '../llm/model-policy.util';
import { AgentDefinition } from '../agents/entities/agent-definition.entity';
import { ToolDefinition } from '../tools/entities/tool-definition.entity';

export interface RunAgentInput {
  tenantId: string;
  agentId?: string;
  agentSlug?: string;
  conversationId: string;
  userMessage: string;
  parentRunId?: string;
  /** Контекст переданный от менеджера воркеру */
  taskContext?: Record<string, any>;
}

export interface RunAgentOutput {
  runId: string;
  result: string;
  tokensUsed: number;
  costUsd: number;
  durationMs: number;
}

const MAX_TOOL_ITERATIONS = 10; // Предохранитель от бесконечного tool-calling цикла
const DELEGATION_TOOL_NAMES = ['delegate_to_agent', 'request_revision'];

/**
 * RuntimeService — оркестратор выполнения агентов.
 *
 * Основной цикл выполнения:
 * 1. Загружаем агента и его инструменты
 * 2. Проверяем бюджет (pre-check)
 * 3. Применяем policy (выбор модели, инструментов)
 * 4. Строим контекст LLM (system prompt + история)
 * 5. Вызываем LLM
 * 6. Если LLM вызвал tool — выполняем, добавляем результат в контекст, повторяем
 * 7. Фиксируем расход бюджета
 * 8. Сохраняем результат в историю
 */
@Injectable()
export class RuntimeService {
  private readonly logger = new Logger(RuntimeService.name);
  private readonly tracer = trace.getTracer('runtime');

  constructor(
    private readonly agentsService: AgentsService,
    private readonly llmService: LlmService,
    private readonly toolsService: ToolsService,
    private readonly policyService: PolicyService,
    private readonly budgetService: BudgetService,
    private readonly historyService: HistoryService,
    private readonly observability: ObservabilityService,
    private readonly knowledgeService: KnowledgeService,
  ) {}

  /**
   * Запускает агента для обработки запроса.
   * Это основной метод, который вызывается из RuntimeController и DelegationService.
   */
  async run(input: RunAgentInput): Promise<RunAgentOutput> {
    const startTime = Date.now();

    return this.tracer.startActiveSpan('agent.run', async (span) => {
      const traceId = span.spanContext().traceId;

      // Определяем агента
      const agent = input.agentId
        ? await this.agentsService.findOne(input.tenantId, input.agentId)
        : await this.agentsService.findBySlug(input.tenantId, input.agentSlug!);

      span.setAttributes({
        'agent.id': agent.id,
        'agent.slug': agent.slug,
        'tenant.id': input.tenantId,
        'conversation.id': input.conversationId,
      });

      // Создаём запись о запуске
      const run = await this.historyService.createRun({
        tenantId: input.tenantId,
        conversationId: input.conversationId,
        agentId: agent.id,
        agentSlug: agent.slug,
        parentRunId: input.parentRunId,
        inputGoal: input.userMessage,
        traceId,
      });

      await this.historyService.updateRun(run.id, { status: 'running' });

      // Сохраняем входящее сообщение пользователя
      await this.historyService.addMessage({
        conversationId: input.conversationId,
        senderType: input.parentRunId ? 'agent' : 'user',
        senderId: input.parentRunId ? input.agentId : undefined,
        content: input.userMessage,
        visibility: input.parentRunId ? 'internal' : 'user_visible',
        runId: run.id,
      });

      try {
        const result = await this.executeAgentLoop(agent, input, run.id);

        const durationMs = Date.now() - startTime;

        await this.historyService.updateRun(run.id, {
          status: 'completed',
          outputResult: result.content,
          modelUsed: result.modelUsed,
          tokensInput: result.totalTokensIn,
          tokensOutput: result.totalTokensOut,
          costUsd: result.totalCost,
          durationMs,
        });

        // Сохраняем ответ агента
        await this.historyService.addMessage({
          conversationId: input.conversationId,
          senderType: 'agent',
          senderId: agent.id,
          senderName: agent.name,
          content: result.content,
          visibility: input.parentRunId ? 'internal' : 'user_visible',
          runId: run.id,
        });

        this.observability.recordRunCompleted(agent.slug, result.totalCost, durationMs);
        span.setStatus({ code: SpanStatusCode.OK });

        return {
          runId: run.id,
          result: result.content,
          tokensUsed: result.totalTokensIn + result.totalTokensOut,
          costUsd: result.totalCost,
          durationMs,
        };
      } catch (error) {
        const durationMs = Date.now() - startTime;
        await this.historyService.updateRun(run.id, {
          status: 'failed',
          errorMessage: error.message,
          durationMs,
        });

        span.recordException(error);
        span.setStatus({ code: SpanStatusCode.ERROR, message: error.message });
        this.logger.error(`Run ${run.id} завершился ошибкой: ${error.message}`);
        throw error;
      } finally {
        span.end();
      }
    });
  }

  /**
   * Основной цикл: LLM → tool calls → LLM → ... → финальный ответ.
   */
  private async executeAgentLoop(
    agent: AgentDefinition,
    input: RunAgentInput,
    runId: string,
  ) {
    const modelPolicy = agent.modelPolicy || {};
    const preferredModel = modelPolicy.preferredModel || 'gpt-4o-mini';
    let selectedModel = preferredModel;
    const degradedModel = resolveDegradedModel(modelPolicy);
    const fallbackModels: string[] = modelPolicy.fallbackModels || [];
    const maxTokens = modelPolicy.maxTokens || 4096;
    const temperature = modelPolicy.temperature ?? 0.7;
    const shortTermTurns = agent.memoryPolicy?.shortTermTurns || 20;

    // Получаем историю диалога
    const history = await this.historyService.getLlmContext(input.conversationId, shortTermTurns);

    const knowledgeContext = await this.fetchKnowledgeContext(
      input.tenantId,
      agent,
      input.userMessage,
    );

    // Загружаем инструменты агента
    const explicitTools = await this.toolsService.findByIds(input.tenantId, agent.toolIds || []);
    const availableTools = await this.withDelegationToolsFallback(
      input.tenantId,
      agent,
      explicitTools,
    );

    // Проверяем бюджет
    const estimatedCost = this.estimateCost(selectedModel, maxTokens);
    const budgetCheck = await this.budgetService.checkBudget(
      input.tenantId,
      agent.id,
      estimatedCost,
      degradedModel,
    );

    if (!budgetCheck.allowed) {
      throw new Error(`Превышен бюджет: ${budgetCheck.reason}`);
    }

    // Деградация модели по бюджету
    if (budgetCheck.suggestedModel) {
      this.logger.warn(`Деградация модели: ${selectedModel} → ${budgetCheck.suggestedModel}`);
      selectedModel = budgetCheck.suggestedModel;
    }

    // Применяем policy
    const policyDecision = this.policyService.evaluate({
      agent,
      availableTools,
      userMessage: input.userMessage,
      conversationHistory: history,
      currentIteration: 0,
      budgetRemaining: budgetCheck.remainingUsd,
    });

    if (policyDecision.overrideModel) {
      this.logger.warn(
        `Policy переопределила модель: ${preferredModel} → ${policyDecision.overrideModel} (${policyDecision.reason})`,
      );
      selectedModel = policyDecision.overrideModel;
    }

    if (selectedModel !== preferredModel) {
      this.logger.log(
        `Итоговая LLM модель: ${selectedModel} (preferred: ${preferredModel}, agent=${agent.slug})`,
      );
    }

    // Конвертируем tools для LLM
    const llmTools = availableTools.map((t) => this.llmService.toolDefinitionToLlmTool(t));

    // Строим начальный стек сообщений
    const messages: LlmMessage[] = [
      {
        role: 'system',
        content: this.buildSystemPrompt(agent, input.taskContext, knowledgeContext),
      },
      ...history.map((h) => ({ role: h.role as 'user' | 'assistant', content: h.content })),
      { role: 'user', content: input.userMessage },
    ];

    let totalTokensIn = 0;
    let totalTokensOut = 0;
    let totalCost = 0;
    let modelUsed = selectedModel;
    let iteration = 0;
    let stepIndex = 0;

    // Резервируем бюджет
    const reservationId = await this.budgetService.reserve(
      input.tenantId,
      agent.id,
      runId,
      estimatedCost,
      selectedModel,
    );

    try {
      // Цикл LLM → tool → LLM
      while (iteration < MAX_TOOL_ITERATIONS) {
        const llmStepStart = Date.now();
        const llmStep = await this.historyService.addStep({
          runId,
          stepType: 'llm_call',
          stepIndex: stepIndex++,
          input: { model: selectedModel, messagesCount: messages.length },
        });

        const llmResult = await this.llmService.generate(
          {
            model: selectedModel,
            messages,
            tools: llmTools.length > 0 ? llmTools : undefined,
            maxTokens,
            temperature,
          },
          fallbackModels,
        );

        modelUsed = llmResult.modelUsed;
        totalTokensIn += llmResult.usage.promptTokens;
        totalTokensOut += llmResult.usage.completionTokens;
        totalCost += llmResult.usage.costUsd;

        await this.historyService.completeStep(llmStep.id, {
          output: { content: llmResult.content?.slice(0, 500), toolCalls: llmResult.toolCalls },
          status: 'completed',
          durationMs: Date.now() - llmStepStart,
          tokensInput: llmResult.usage.promptTokens,
          tokensOutput: llmResult.usage.completionTokens,
          costUsd: llmResult.usage.costUsd,
        });

        // Если нет tool calls — это финальный ответ
        if (!llmResult.toolCalls || llmResult.toolCalls.length === 0) {
          // Добавляем ответ в историю сообщений для следующих итераций
          messages.push({ role: 'assistant', content: llmResult.content });

          return { content: llmResult.content, modelUsed, totalTokensIn, totalTokensOut, totalCost };
        }

        // Обрабатываем tool calls
        messages.push({
          role: 'assistant',
          content: llmResult.content || '',
          toolCalls: llmResult.toolCalls,
        });

        for (const toolCall of llmResult.toolCalls) {
          const toolArgs = this.parseJson(toolCall.function.arguments);
          const toolStep = await this.historyService.addStep({
            runId,
            stepType: 'tool_call',
            stepIndex: stepIndex++,
            input: { toolName: toolCall.function.name, args: toolArgs },
          });

          const toolResult = await this.toolsService.execute(
            input.tenantId,
            toolCall.function.name,
            toolArgs,
            { tenantId: input.tenantId, agentId: agent.id, runId, stepId: toolStep.id },
          );

          await this.historyService.completeStep(toolStep.id, {
            output: toolResult,
            status: toolResult.success ? 'completed' : 'failed',
            durationMs: toolResult.durationMs,
            errorMessage: toolResult.error,
          });

          // Добавляем результат tool в стек сообщений
          messages.push({
            role: 'tool',
            toolCallId: toolCall.id,
            content: toolResult.success
              ? JSON.stringify(toolResult.data)
              : `Ошибка: ${toolResult.error}`,
          });
        }

        iteration++;
      }

      // Достигли лимита итераций — возвращаем последний ответ
      this.logger.warn(`Run ${runId}: достигнут лимит tool-calling итераций (${MAX_TOOL_ITERATIONS})`);
      const lastContent = messages.filter((m) => m.role === 'assistant').pop()?.content || '';
      return {
        content: typeof lastContent === 'string' ? lastContent : JSON.stringify(lastContent),
        modelUsed,
        totalTokensIn,
        totalTokensOut,
        totalCost,
      };
    } finally {
      // Фиксируем фактический расход
      const accounts = await Promise.all([
        this.budgetService.getOrCreateAccount('tenant', input.tenantId, 'daily'),
        this.budgetService.getOrCreateAccount('agent', agent.id, 'daily'),
      ]);

      for (const account of accounts) {
        await this.budgetService.commit({
          accountId: account.id,
          reservationId,
          runId,
          stepId: '',
          model: modelUsed,
          actualInputTokens: totalTokensIn,
          actualOutputTokens: totalTokensOut,
          actualCostUsd: totalCost,
        });
      }
    }
  }

  /**
   * Строит системный промпт агента, добавляя контекст задачи если есть.
   */
  private buildSystemPrompt(
    agent: AgentDefinition,
    taskContext?: Record<string, any>,
    knowledgeContext?: string,
  ): string {
    const identity = agent.identity || {};
    let prompt = identity.systemPrompt || `Ты — ${agent.name}.`;

    if (identity.persona) {
      prompt = `${prompt}\n\nПерсонаж: ${identity.persona}`;
    }

    if (identity.communicationStyle) {
      const styles: Record<string, string> = {
        formal: 'Общайся формально и профессионально.',
        friendly: 'Общайся дружелюбно и непринуждённо.',
        technical: 'Используй технический язык и точные формулировки.',
        creative: 'Будь творческим и нестандартным в ответах.',
      };
      prompt += `\n\n${styles[identity.communicationStyle] || ''}`;
    }

    if (taskContext && Object.keys(taskContext).length > 0) {
      prompt += `\n\nКонтекст задачи:\n${JSON.stringify(taskContext, null, 2)}`;
    }

    // Добавляем фрагменты промпта
    if (identity.promptFragments?.length) {
      prompt += '\n\n' + identity.promptFragments.join('\n\n');
    }

    if (knowledgeContext?.trim()) {
      prompt += `\n\n${knowledgeContext.trim()}`;
    }

    return prompt;
  }

  /**
   * RAG: подтягивает релевантные чанки из источников, привязанных к агенту (knowledgeSourceIds).
   */
  private async fetchKnowledgeContext(
    tenantId: string,
    agent: AgentDefinition,
    userMessage: string,
  ): Promise<string> {
    const ids = (agent.knowledgeSourceIds || []).filter(Boolean);
    if (!ids.length) {
      return '';
    }

    try {
      const rawTopK = Number(agent.memoryPolicy?.ragTopK);
      const topK = Number.isFinite(rawTopK) && rawTopK > 0 ? Math.min(Math.floor(rawTopK), 20) : 8;
      const results = await this.knowledgeService.retrieve(tenantId, ids, userMessage, topK);
      if (!results.length) {
        return '';
      }

      const blocks = results.map(
        (r, i) =>
          `#### [${i + 1}] ${r.sourceName} (релевантность: ${r.relevanceScore.toFixed(4)})\n${r.content}`,
      );

      return [
        '### Контекст из базы знаний',
        'Ниже — фрагменты, наиболее близкие к последнему сообщению пользователя. Используй их, если они по делу; иначе отвечай без них.',
        '',
        ...blocks,
      ].join('\n\n');
    } catch (error) {
      this.logger.warn(`RAG: не удалось получить контекст базы знаний: ${error.message}`);
      return '';
    }
  }

  private estimateCost(model: string, maxTokens: number): number {
    // Грубая оценка: 2000 токенов на входе + maxTokens на выходе
    return calculateCost(model, 2000, maxTokens);
  }

  private parseJson(str: string): any {
    try {
      return JSON.parse(str);
    } catch {
      return { raw: str };
    }
  }

  /**
   * Для supervisor-агентов подмешиваем delegation tools по именам,
   * даже если toolIds не были заполнены вручную.
   */
  private async withDelegationToolsFallback(
    tenantId: string,
    agent: AgentDefinition,
    explicitTools: ToolDefinition[],
  ): Promise<ToolDefinition[]> {
    if (agent.collaborationPolicy?.role !== 'supervisor') {
      return explicitTools;
    }

    const missingNames = DELEGATION_TOOL_NAMES.filter(
      (name) => !explicitTools.some((tool) => tool.name === name),
    );
    if (missingNames.length === 0) {
      return explicitTools;
    }

    const allTools = await this.toolsService.findAll(tenantId);
    const fallbackTools = allTools.filter(
      (tool) => tool.isActive && missingNames.includes(tool.name),
    );

    if (fallbackTools.length > 0) {
      this.logger.warn(
        `Agent "${agent.slug}" не содержит delegation toolIds. Использован fallback по именам: ${fallbackTools
          .map((tool) => tool.name)
          .join(', ')}`,
      );
    }

    return [...explicitTools, ...fallbackTools];
  }
}
