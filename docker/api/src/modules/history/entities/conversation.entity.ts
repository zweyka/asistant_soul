import { Entity, Column, Index, OneToMany } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { Message } from './message.entity';
import { AgentRun } from './agent-run.entity';

/** Диалог (сессия общения пользователя с агентом или группой агентов) */
@Entity('conversations')
@Index(['tenantId', 'createdAt'])
export class Conversation extends BaseEntity {
  @Column({ length: 100 })
  @Index()
  tenantId: string;

  /** ID пользователя или внешней системы */
  @Column({ length: 200, nullable: true })
  userId: string;

  /** Заголовок диалога (генерируется автоматически или задаётся) */
  @Column({ length: 500, nullable: true })
  title: string;

  /** Канал: web, api, telegram, slack, etc. */
  @Column({ length: 50, default: 'api' })
  channel: string;

  @Column({
    type: 'enum',
    enum: ['active', 'paused', 'completed', 'archived'],
    default: 'active',
  })
  status: string;

  /** Главный агент диалога (supervisor или standalone) */
  @Column({ length: 100, nullable: true })
  primaryAgentId: string;

  /** Метаданные: пользовательский контекст, теги, источник */
  @Column({ type: 'json', nullable: true })
  metadata: Record<string, any>;

  @OneToMany(() => Message, (msg) => msg.conversation)
  messages: Message[];

  @OneToMany(() => AgentRun, (run) => run.conversation)
  runs: AgentRun[];
}
