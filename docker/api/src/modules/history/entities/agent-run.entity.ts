import { Entity, Column, Index, ManyToOne, OneToMany, JoinColumn } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { Conversation } from './conversation.entity';
import { RunStep } from './run-step.entity';

/**
 * AgentRun — один "прогон" агента для ответа на запрос.
 *
 * Иерархия: один Run может создавать дочерние Run (при делегировании).
 * parentRunId указывает на Run менеджера, из которого пришла задача.
 */
@Entity('agent_runs')
@Index(['conversationId', 'createdAt'])
@Index(['tenantId', 'agentId'])
export class AgentRun extends BaseEntity {
  @Column({ length: 100 })
  @Index()
  tenantId: string;

  @Column()
  @Index()
  conversationId: string;

  @ManyToOne(() => Conversation, (conv) => conv.runs)
  @JoinColumn({ name: 'conversationId' })
  conversation: Conversation;

  /** ID AgentDefinition */
  @Column({ length: 100 })
  agentId: string;

  /** Slug агента для удобства */
  @Column({ length: 100, nullable: true })
  agentSlug: string;

  /** Родительский run (при делегировании от менеджера) */
  @Column({ nullable: true })
  parentRunId: string;

  /** Задача, переданная агенту */
  @Column({ type: 'text', nullable: true })
  inputGoal: string;

  /** Финальный ответ агента */
  @Column({ type: 'longtext', nullable: true })
  outputResult: string;

  @Column({
    type: 'enum',
    enum: ['pending', 'running', 'completed', 'failed', 'cancelled'],
    default: 'pending',
  })
  @Index()
  status: string;

  /** Использованная LLM модель */
  @Column({ length: 100, nullable: true })
  modelUsed: string;

  /** Статистика токенов */
  @Column({ type: 'int', default: 0 })
  tokensInput: number;

  @Column({ type: 'int', default: 0 })
  tokensOutput: number;

  /** Стоимость в USD */
  @Column({ type: 'decimal', precision: 10, scale: 6, default: 0 })
  costUsd: number;

  /** Общее время выполнения в мс */
  @Column({ type: 'int', nullable: true })
  durationMs: number;

  /** ID текущего шага (для воспроизводимости) */
  @Column({ nullable: true })
  currentStepId: string;

  /** Сообщение об ошибке */
  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  /** OTel Trace ID для связи с Jaeger */
  @Column({ length: 64, nullable: true })
  traceId: string;

  @Column({ type: 'json', nullable: true })
  metadata: Record<string, any>;

  @OneToMany(() => RunStep, (step) => step.run)
  steps: RunStep[];
}
