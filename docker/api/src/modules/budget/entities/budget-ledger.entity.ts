import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

/**
 * BudgetLedger — неизменяемый лог всех финансовых операций.
 *
 * Каждая операция создаёт новую запись (immutable append-only ledger).
 * Типы записей:
 * - reserve: предрезерв бюджета перед LLM вызовом
 * - commit: фактическое списание после вызова
 * - release: освобождение резерва (если фактические токены меньше)
 * - refund: возврат при ошибке
 */
@Entity('budget_ledger')
@Index(['accountId', 'createdAt'])
@Index(['runId'])
export class BudgetLedger extends BaseEntity {
  @Column()
  @Index()
  accountId: string;

  @Column({ length: 200, nullable: true })
  runId: string;

  @Column({ length: 200, nullable: true })
  stepId: string;

  @Column({ type: 'enum', enum: ['reserve', 'commit', 'release', 'refund'] })
  type: string;

  /** Сумма операции в USD (всегда положительная) */
  @Column({ type: 'decimal', precision: 10, scale: 6 })
  amountUsd: number;

  /** Модель, вызов которой породил операцию */
  @Column({ length: 100, nullable: true })
  model: string;

  @Column({ type: 'int', nullable: true })
  tokensInput: number;

  @Column({ type: 'int', nullable: true })
  tokensOutput: number;

  /** Причина/описание операции */
  @Column({ type: 'text', nullable: true })
  reason: string;

  @Column({ type: 'json', nullable: true })
  metadata: Record<string, any>;
}
