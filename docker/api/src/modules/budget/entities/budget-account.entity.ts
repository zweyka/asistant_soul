import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

/**
 * BudgetAccount — бюджетный счёт.
 *
 * Поддерживает разные скоупы: tenant, agent, user, project.
 * Один скоуп может иметь несколько счетов с разными периодами (daily/monthly).
 */
@Entity('budget_accounts')
@Index(['scopeType', 'scopeId', 'period'], { unique: true })
export class BudgetAccount extends BaseEntity {
  /** Тип скоупа: tenant | agent | user | project */
  @Column({ length: 50 })
  scopeType: string;

  /** ID скоупа (tenantId, agentId, userId, projectId) */
  @Column({ length: 200 })
  scopeId: string;

  /** Период: daily | monthly | total */
  @Column({ length: 20 })
  period: string;

  /** Лимит в USD */
  @Column({ type: 'decimal', precision: 10, scale: 4 })
  limitUsd: number;

  /** Текущий расход в USD */
  @Column({ type: 'decimal', precision: 10, scale: 6, default: 0 })
  spentUsd: number;

  /** Зарезервировано (предрезерв на текущие запросы) */
  @Column({ type: 'decimal', precision: 10, scale: 6, default: 0 })
  reservedUsd: number;

  /**
   * Режим превышения лимита:
   * - hard_limit: блокировать запросы
   * - soft_limit: предупреждение + деградация (более дешёвая модель)
   */
  @Column({ type: 'enum', enum: ['hard_limit', 'soft_limit'], default: 'soft_limit' })
  limitMode: string;

  /** Начало текущего периода */
  @Column({ type: 'datetime' })
  periodStart: Date;

  /** Конец текущего периода */
  @Column({ type: 'datetime' })
  periodEnd: Date;

  @Column({ default: true })
  isActive: boolean;
}
