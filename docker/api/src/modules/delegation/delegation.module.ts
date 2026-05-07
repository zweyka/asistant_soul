import { Module } from '@nestjs/common';
import { DelegationService } from './delegation.service';
import { AgentsModule } from '../agents/agents.module';
import { RuntimeModule } from '../runtime/runtime.module';
import { HistoryModule } from '../history/history.module';
import { ToolsModule } from '../tools/tools.module';

/**
 * DelegationModule — мультиагентное взаимодействие.
 *
 * Реализует паттерн Supervisor/Worker:
 * - менеджер декомпозирует задачу
 * - делегирует подзадачи воркерам через delegation tools
 * - собирает результаты и при необходимости просит ревизию
 *
 * DelegationService регистрирует специальные delegation tools
 * в ToolsService при старте приложения.
 */
@Module({
  imports: [AgentsModule, RuntimeModule, HistoryModule, ToolsModule],
  providers: [DelegationService],
  exports: [DelegationService],
})
export class DelegationModule {}
