import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HistoryService } from './history.service';
import { HistoryController } from './history.controller';
import { Conversation } from './entities/conversation.entity';
import { Message } from './entities/message.entity';
import { AgentRun } from './entities/agent-run.entity';
import { RunStep } from './entities/run-step.entity';

/**
 * HistoryModule — полная история диалогов, запусков агентов и шагов.
 *
 * Экспортирует HistoryService для RuntimeModule и DelegationModule.
 */
@Module({
  imports: [TypeOrmModule.forFeature([Conversation, Message, AgentRun, RunStep])],
  controllers: [HistoryController],
  providers: [HistoryService],
  exports: [HistoryService],
})
export class HistoryModule {}
