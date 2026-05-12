import { Module } from '@nestjs/common';
import { RuntimeService } from './runtime.service';
import { RuntimeController } from './runtime.controller';
import { AgentsModule } from '../agents/agents.module';
import { LlmModule } from '../llm/llm.module';
import { ToolsModule } from '../tools/tools.module';
import { PolicyModule } from '../policy/policy.module';
import { BudgetModule } from '../budget/budget.module';
import { HistoryModule } from '../history/history.module';
import { ObservabilityModule } from '../observability/observability.module';
import { KnowledgeModule } from '../knowledge/knowledge.module';

/**
 * RuntimeModule — оркестратор выполнения агентов.
 * Связывает все доменные модули в единый цикл исполнения.
 */
@Module({
  imports: [
    AgentsModule,
    LlmModule,
    ToolsModule,
    PolicyModule,
    BudgetModule,
    HistoryModule,
    ObservabilityModule,
    KnowledgeModule,
  ],
  controllers: [RuntimeController],
  providers: [RuntimeService],
  exports: [RuntimeService],
})
export class RuntimeModule {}
