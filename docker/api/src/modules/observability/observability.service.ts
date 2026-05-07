import { Injectable, Logger } from '@nestjs/common';
import { Counter, Histogram, Registry, Gauge } from 'prom-client';

/**
 * ObservabilityService — метрики Prometheus для платформы.
 *
 * Метрики:
 * - agent_run_total{agent,status} — общее число запусков агентов
 * - agent_run_duration_ms{agent} — время ответа агента
 * - llm_call_total{model,provider,status} — вызовы LLM
 * - llm_cost_usd_total{tenant,agent,model} — суммарная стоимость
 * - llm_tokens_total{direction,model} — токены
 * - tool_call_total{tool,status} — вызовы инструментов
 * - tool_call_duration_ms{tool} — время инструментов
 * - budget_blocked_total{scope_type} — блокировки по бюджету
 * - delegation_total{supervisor,worker} — делегирования
 *
 * Все метрики экспортируются на GET /api/v1/metrics
 */
@Injectable()
export class ObservabilityService {
  private readonly logger = new Logger(ObservabilityService.name);
  readonly registry: Registry;

  // --- Run метрики ---
  private readonly runTotal: Counter;
  private readonly runDuration: Histogram;

  // --- LLM метрики ---
  private readonly llmCallTotal: Counter;
  private readonly llmCostTotal: Counter;
  private readonly llmTokensTotal: Counter;

  // --- Tool метрики ---
  private readonly toolCallTotal: Counter;
  private readonly toolDuration: Histogram;

  // --- Budget метрики ---
  private readonly budgetBlockedTotal: Counter;
  private readonly budgetRemainingGauge: Gauge;

  // --- Delegation метрики ---
  private readonly delegationTotal: Counter;

  constructor() {
    this.registry = new Registry();

    this.runTotal = new Counter({
      name: 'agent_run_total',
      help: 'Общее число запусков агентов',
      labelNames: ['agent', 'status'],
      registers: [this.registry],
    });

    this.runDuration = new Histogram({
      name: 'agent_run_duration_ms',
      help: 'Время выполнения агента (мс)',
      labelNames: ['agent'],
      buckets: [100, 500, 1000, 2000, 5000, 10000, 30000],
      registers: [this.registry],
    });

    this.llmCallTotal = new Counter({
      name: 'llm_call_total',
      help: 'Число вызовов LLM',
      labelNames: ['model', 'status'],
      registers: [this.registry],
    });

    this.llmCostTotal = new Counter({
      name: 'llm_cost_usd_total',
      help: 'Суммарные расходы на LLM (USD)',
      labelNames: ['tenant', 'agent', 'model'],
      registers: [this.registry],
    });

    this.llmTokensTotal = new Counter({
      name: 'llm_tokens_total',
      help: 'Суммарное число LLM токенов',
      labelNames: ['direction', 'model'],
      registers: [this.registry],
    });

    this.toolCallTotal = new Counter({
      name: 'tool_call_total',
      help: 'Число вызовов инструментов',
      labelNames: ['tool', 'status'],
      registers: [this.registry],
    });

    this.toolDuration = new Histogram({
      name: 'tool_call_duration_ms',
      help: 'Время выполнения инструмента (мс)',
      labelNames: ['tool'],
      buckets: [10, 50, 100, 500, 1000, 5000, 30000],
      registers: [this.registry],
    });

    this.budgetBlockedTotal = new Counter({
      name: 'budget_blocked_total',
      help: 'Число блокировок по бюджету',
      labelNames: ['scope_type'],
      registers: [this.registry],
    });

    this.budgetRemainingGauge = new Gauge({
      name: 'budget_remaining_usd',
      help: 'Остаток бюджета (USD)',
      labelNames: ['scope_type', 'scope_id', 'period'],
      registers: [this.registry],
    });

    this.delegationTotal = new Counter({
      name: 'delegation_total',
      help: 'Число делегирований между агентами',
      labelNames: ['supervisor', 'worker'],
      registers: [this.registry],
    });
  }

  // ==============================
  // Публичные методы для записи
  // ==============================

  recordRunCompleted(agentSlug: string, costUsd: number, durationMs: number) {
    this.runTotal.inc({ agent: agentSlug, status: 'completed' });
    this.runDuration.observe({ agent: agentSlug }, durationMs);
  }

  recordRunFailed(agentSlug: string) {
    this.runTotal.inc({ agent: agentSlug, status: 'failed' });
  }

  recordLlmCall(model: string, status: 'success' | 'error') {
    this.llmCallTotal.inc({ model, status });
  }

  recordLlmUsage(params: {
    tenantId: string;
    agentSlug: string;
    model: string;
    tokensIn: number;
    tokensOut: number;
    costUsd: number;
  }) {
    this.llmCostTotal.inc(
      { tenant: params.tenantId, agent: params.agentSlug, model: params.model },
      params.costUsd,
    );
    this.llmTokensTotal.inc({ direction: 'input', model: params.model }, params.tokensIn);
    this.llmTokensTotal.inc({ direction: 'output', model: params.model }, params.tokensOut);
  }

  recordToolCall(toolName: string, status: 'success' | 'error', durationMs: number) {
    this.toolCallTotal.inc({ tool: toolName, status });
    this.toolDuration.observe({ tool: toolName }, durationMs);
  }

  recordBudgetBlocked(scopeType: string) {
    this.budgetBlockedTotal.inc({ scope_type: scopeType });
  }

  recordDelegation(supervisorSlug: string, workerSlug: string) {
    this.delegationTotal.inc({ supervisor: supervisorSlug, worker: workerSlug });
  }

  setBudgetRemaining(scopeType: string, scopeId: string, period: string, remaining: number) {
    this.budgetRemainingGauge.set({ scope_type: scopeType, scope_id: scopeId, period }, remaining);
  }

  async getMetrics(): Promise<string> {
    return this.registry.metrics();
  }
}
