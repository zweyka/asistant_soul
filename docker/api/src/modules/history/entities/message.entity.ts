import { Entity, Column, Index, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { Conversation } from './conversation.entity';

/**
 * Сообщение в диалоге.
 *
 * visibility:
 * - user_visible: видимо пользователю (обычные сообщения)
 * - internal: внутренняя коммуникация агентов (не показывается пользователю)
 * - system: системные служебные сообщения
 */
@Entity('messages')
@Index(['conversationId', 'createdAt'])
export class Message extends BaseEntity {
  @Column()
  @Index()
  conversationId: string;

  @ManyToOne(() => Conversation, (conv) => conv.messages)
  @JoinColumn({ name: 'conversationId' })
  conversation: Conversation;

  /**
   * Тип отправителя:
   * - user: человек
   * - agent: AI агент
   * - system: система
   * - tool: результат вызова инструмента
   */
  @Column({ type: 'enum', enum: ['user', 'agent', 'system', 'tool'] })
  senderType: string;

  /** ID отправителя (userId или agentId) */
  @Column({ length: 200, nullable: true })
  senderId: string;

  /** Имя отправителя для отображения */
  @Column({ length: 200, nullable: true })
  senderName: string;

  /** Текстовое содержимое сообщения */
  @Column({ type: 'longtext', nullable: true })
  content: string;

  /** Структурированный контент (для tool results, артефактов) */
  @Column({ type: 'json', nullable: true })
  contentData: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ['user_visible', 'internal', 'system'],
    default: 'user_visible',
  })
  visibility: string;

  /** ID запуска агента, породившего это сообщение */
  @Column({ nullable: true })
  runId: string;

  /** Ссылки на источники знаний (citations) */
  @Column({ type: 'json', nullable: true })
  citations: Array<{
    chunkId: string;
    sourceTitle: string;
    relevanceScore: number;
  }>;

  @Column({ type: 'json', nullable: true })
  metadata: Record<string, any>;
}
