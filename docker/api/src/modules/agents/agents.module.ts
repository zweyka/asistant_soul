import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AgentsController } from './agents.controller';
import { AgentsService } from './agents.service';
import { AgentDefinition } from './entities/agent-definition.entity';

/**
 * AgentsModule — управление агентами.
 * Хранит конфигурации (AgentDefinition) и предоставляет
 * AgentsService для других модулей (RuntimeModule, DelegationModule).
 */
@Module({
  imports: [TypeOrmModule.forFeature([AgentDefinition])],
  controllers: [AgentsController],
  providers: [AgentsService],
  exports: [AgentsService],
})
export class AgentsModule {}
