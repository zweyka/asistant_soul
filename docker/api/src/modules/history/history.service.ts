import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Conversation } from './entities/conversation.entity';
import { Message } from './entities/message.entity';
import { AgentRun } from './entities/agent-run.entity';
import { RunStep } from './entities/run-step.entity';

/**
 * HistoryService — хранение и доступ к истории диалогов,
 * запусков агентов и пошаговых трасс.
 *
 * Все данные хранятся в MySQL. Для больших проектов рекомендуется
 * партиционирование таблиц messages и run_steps по дате.
 */
@Injectable()
export class HistoryService {
  private readonly logger = new Logger(HistoryService.name);

  constructor(
    @InjectRepository(Conversation)
    private readonly convRepo: Repository<Conversation>,
    @InjectRepository(Message)
    private readonly msgRepo: Repository<Message>,
    @InjectRepository(AgentRun)
    private readonly runRepo: Repository<AgentRun>,
    @InjectRepository(RunStep)
    private readonly stepRepo: Repository<RunStep>,
  ) {}

  // ==============================
  // Conversations
  // ==============================

  async createConversation(
    tenantId: string,
    data: {
      userId?: string;
      title?: string;
      channel?: string;
      primaryAgentId?: string;
      metadata?: Record<string, any>;
    },
  ): Promise<Conversation> {
    const conv = this.convRepo.create({ ...data, tenantId });
    return this.convRepo.save(conv);
  }

  async getConversation(tenantId: string, id: string): Promise<Conversation> {
    const conv = await this.convRepo.findOne({ where: { id, tenantId } });
    if (!conv) throw new NotFoundException(`Диалог ${id} не найден`);
    return conv;
  }

  async listConversations(tenantId: string, userId?: string): Promise<Conversation[]> {
    const where: any = { tenantId };
    if (userId) where.userId = userId;
    return this.convRepo.find({ where, order: { createdAt: 'DESC' }, take: 50 });
  }

  async updateConversationStatus(id: string, status: string): Promise<void> {
    await this.convRepo.update(id, { status });
  }

  // ==============================
  // Messages
  // ==============================

  async addMessage(data: {
    conversationId: string;
    senderType: 'user' | 'agent' | 'system' | 'tool';
    senderId?: string;
    senderName?: string;
    content?: string;
    contentData?: Record<string, any>;
    visibility?: 'user_visible' | 'internal' | 'system';
    runId?: string;
    citations?: any[];
    metadata?: Record<string, any>;
  }): Promise<Message> {
    const msg = this.msgRepo.create({
      ...data,
      visibility: data.visibility || 'user_visible',
    });
    return this.msgRepo.save(msg);
  }

  async getConversationMessages(
    conversationId: string,
    includeInternal = false,
    limit = 100,
  ): Promise<Message[]> {
    const qb = this.msgRepo
      .createQueryBuilder('m')
      .where('m.conversationId = :id', { id: conversationId })
      .orderBy('m.createdAt', 'ASC')
      .take(limit);

    if (!includeInternal) {
      qb.andWhere('m.visibility = :v', { v: 'user_visible' });
    }

    return qb.getMany();
  }

  // ==============================
  // Agent Runs
  // ==============================

  async createRun(data: {
    tenantId: string;
    conversationId: string;
    agentId: string;
    agentSlug?: string;
    parentRunId?: string;
    inputGoal?: string;
    traceId?: string;
    metadata?: Record<string, any>;
  }): Promise<AgentRun> {
    const run = this.runRepo.create({ ...data, status: 'pending' });
    return this.runRepo.save(run);
  }

  async updateRun(
    id: string,
    update: Partial<Pick<AgentRun, 'status' | 'outputResult' | 'modelUsed' | 'tokensInput' | 'tokensOutput' | 'costUsd' | 'durationMs' | 'errorMessage'>>,
  ): Promise<void> {
    await this.runRepo.update(id, update as any);
  }

  async getRun(id: string): Promise<AgentRun> {
    const run = await this.runRepo.findOne({ where: { id }, relations: ['steps'] });
    if (!run) throw new NotFoundException(`Run ${id} не найден`);
    return run;
  }

  async getConversationRuns(conversationId: string): Promise<AgentRun[]> {
    return this.runRepo.find({
      where: { conversationId },
      order: { createdAt: 'ASC' },
    });
  }

  // ==============================
  // Run Steps
  // ==============================

  async addStep(data: {
    runId: string;
    stepType: string;
    stepIndex: number;
    input?: Record<string, any>;
    spanId?: string;
  }): Promise<RunStep> {
    const step = this.stepRepo.create({ ...data, status: 'running' });
    return this.stepRepo.save(step);
  }

  async completeStep(
    id: string,
    data: {
      output?: Record<string, any>;
      status: 'completed' | 'failed' | 'skipped';
      durationMs?: number;
      tokensInput?: number;
      tokensOutput?: number;
      costUsd?: number;
      errorMessage?: string;
    },
  ): Promise<void> {
    await this.stepRepo.update(id, data as any);
  }

  /** Возвращает историю сообщений в формате для LLM (последние N сообщений) */
  async getLlmContext(
    conversationId: string,
    maxTurns = 20,
  ): Promise<Array<{ role: string; content: string }>> {
    const messages = await this.msgRepo.find({
      where: { conversationId, visibility: 'user_visible' },
      order: { createdAt: 'DESC' },
      take: maxTurns,
    });

    return messages
      .reverse()
      .filter((m) => m.senderType === 'user' || m.senderType === 'agent')
      .map((m) => ({
        role: m.senderType === 'user' ? 'user' : 'assistant',
        content: m.content || JSON.stringify(m.contentData || ''),
      }));
  }
}
