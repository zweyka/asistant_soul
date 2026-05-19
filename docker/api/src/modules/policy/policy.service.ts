import { Injectable, Logger } from '@nestjs/common';
import { AgentDefinition } from '../agents/entities/agent-definition.entity';
import { ToolDefinition } from '../tools/entities/tool-definition.entity';
import {
  resolveDegradedModel,
  resolvePolicyOverrideModel,
} from '../llm/model-policy.util';

/**
 * Результат принятия решения policy engine.
 */
export interface PolicyDecision {
  /** Разрешить ли исполнение */
  allow: boolean;
  /** Выбранный инструмент (если policy требует принудительного вызова) */
  forceTool?: string;
  /** Переопределение модели (при деградации по бюджету) */
  overrideModel?: string;
  /** Причина решения (для логирования и трейсинга) */
  reason: string;
  /** Дополнительные параметры (передаются в контекст LLM) */
  contextAdditions?: Record<string, any>;
}

/**
 * Контекст для принятия решения.
 */
export interface PolicyContext {
  agent: AgentDefinition;
  availableTools: ToolDefinition[];
  userMessage: string;
  conversationHistory: Array<{ role: string; content: string }>;
  currentIteration: number;
  budgetRemaining?: number;
  /** Дополнительные данные (интент, сущности, etc.) */
  extras?: Record<string, any>;
}

/**
 * PolicyService — движок правил выбора инструментов и действий.
 *
 * Правила применяются в порядке priority (от высокого к низкому).
 * Первое совпавшее правило определяет действие.
 *
 * Структура правила в routingPolicy агента:
 * {
 *   rules: [
 *     {
 *       name: "always_search_for_urls",
 *       priority: 100,
 *       condition: { messageContains: ["http", "www", "сайт"] },
 *       action: { forceTool: "web_search" }
 *     },
 *     {
 *       name: "budget_degrade",
 *       priority: 90,
 *       condition: { budgetRemainingUsd: { lt: 0.10 } },
 *       action: { overrideModel: "gpt-4o-mini" }
 *     }
 *   ]
 * }
 */
@Injectable()
export class PolicyService {
  private readonly logger = new Logger(PolicyService.name);

  /**
   * Применяет routing policy агента к текущему контексту.
   * Возвращает решение: разрешить/запретить + переопределения.
   */
  evaluate(context: PolicyContext): PolicyDecision {
    const { agent, budgetRemaining } = context;
    const rules = (agent.routingPolicy?.rules as PolicyRule[]) || [];

    // Сортируем по приоритету (больше = важнее)
    const sortedRules = [...rules].sort((a, b) => (b.priority || 0) - (a.priority || 0));

    for (const rule of sortedRules) {
      if (this.matchesCondition(rule.condition, context)) {
        this.logger.debug(`Policy rule "${rule.name}" сработало для агента ${agent.slug}`);
        return {
          allow: rule.action.allow !== false,
          forceTool: rule.action.forceTool,
          overrideModel: resolvePolicyOverrideModel(
            rule.action.overrideModel,
            agent.modelPolicy,
          ),
          reason: `Правило "${rule.name}"`,
          contextAdditions: rule.action.contextAdditions,
        };
      }
    }

    // Деградация модели по бюджету (глобальное правило)
    if (budgetRemaining !== undefined && budgetRemaining < 0.05) {
      return {
        allow: true,
        overrideModel: resolveDegradedModel(agent.modelPolicy),
        reason: 'Автодеградация: бюджет ниже $0.05',
      };
    }

    return { allow: true, reason: 'Нет применимых правил — разрешить по умолчанию' };
  }

  /**
   * Определяет, нужно ли агенту использовать tool-calling в текущем контексте.
   * Возвращает инструменты, которые должны быть предложены LLM.
   */
  selectAvailableTools(
    agent: AgentDefinition,
    allTools: ToolDefinition[],
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _ctx?: PolicyContext,
  ): ToolDefinition[] {
    const maxTools = agent.routingPolicy?.maxToolsPerCall || 10;

    // Фильтруем инструменты: только разрешённые и активные
    const allowed = allTools.filter(
      (t) => agent.toolIds.includes(t.id) && t.isActive,
    );

    return allowed.slice(0, maxTools);
  }

  private matchesCondition(condition: PolicyCondition | undefined, ctx: PolicyContext): boolean {
    if (!condition) return false;

    const { messageContains, budgetRemainingUsd, iterationGte, iterationLte } = condition;

    if (messageContains && Array.isArray(messageContains)) {
      const lower = ctx.userMessage.toLowerCase();
      const matches = messageContains.some((kw) => lower.includes(kw.toLowerCase()));
      if (!matches) return false;
    }

    if (budgetRemainingUsd !== undefined && ctx.budgetRemaining !== undefined) {
      if (budgetRemainingUsd.lt !== undefined && ctx.budgetRemaining >= budgetRemainingUsd.lt) return false;
      if (budgetRemainingUsd.gt !== undefined && ctx.budgetRemaining <= budgetRemainingUsd.gt) return false;
    }

    if (iterationGte !== undefined && ctx.currentIteration < iterationGte) return false;
    if (iterationLte !== undefined && ctx.currentIteration > iterationLte) return false;

    return true;
  }
}

// --- Внутренние типы ---

interface PolicyRule {
  name: string;
  priority?: number;
  condition?: PolicyCondition;
  action: PolicyAction;
}

interface PolicyCondition {
  messageContains?: string[];
  budgetRemainingUsd?: { lt?: number; gt?: number };
  iterationGte?: number;
  iterationLte?: number;
}

interface PolicyAction {
  allow?: boolean;
  forceTool?: string;
  overrideModel?: string;
  contextAdditions?: Record<string, any>;
}
