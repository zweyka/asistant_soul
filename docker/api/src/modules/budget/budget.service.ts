import {
  Injectable,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import * as dayjs from 'dayjs';
import { BudgetAccount } from './entities/budget-account.entity';
import { BudgetLedger } from './entities/budget-ledger.entity';

export interface BudgetCheckResult {
  allowed: boolean;
  reason?: string;
  /** Если allowed=false но режим soft_limit — предлагаем более дешёвую модель */
  suggestedModel?: string;
  remainingUsd?: number;
}

export interface CommitBudgetParams {
  accountId: string;
  reservationId: string;
  runId: string;
  stepId: string;
  model: string;
  actualInputTokens: number;
  actualOutputTokens: number;
  actualCostUsd: number;
}

/**
 * BudgetService — управление бюджетом LLM вызовов.
 *
 * Двухфазный подход:
 * 1. reserve() — предрезервируем максимальную стоимость ДО вызова LLM
 * 2. commit() — фиксируем фактическую стоимость ПОСЛЕ вызова
 * 3. release() — освобождаем неиспользованный резерв
 *
 * Всё работает в рамках транзакции (optimistic locking) чтобы
 * избежать race condition при параллельных вызовах.
 */
@Injectable()
export class BudgetService {
  private readonly logger = new Logger(BudgetService.name);

  constructor(
    @InjectRepository(BudgetAccount)
    private readonly accountRepo: Repository<BudgetAccount>,
    @InjectRepository(BudgetLedger)
    private readonly ledgerRepo: Repository<BudgetLedger>,
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Инициализирует или возвращает существующий бюджетный счёт.
   * Вызывается при первом запросе или при смене периода.
   */
  async getOrCreateAccount(
    scopeType: string,
    scopeId: string,
    period: 'daily' | 'monthly',
    limitUsd?: number,
  ): Promise<BudgetAccount> {
    const now = dayjs();
    const periodStart = period === 'daily' ? now.startOf('day') : now.startOf('month');
    const periodEnd = period === 'daily' ? now.endOf('day') : now.endOf('month');

    // Ищем актуальный счёт (не истёкший)
    let account = await this.accountRepo.findOne({
      where: {
        scopeType,
        scopeId,
        period,
      },
    });

    // Если счёт устарел — сбрасываем расходы (новый период)
    if (account && dayjs(account.periodEnd).isBefore(now)) {
      account.spentUsd = 0;
      account.reservedUsd = 0;
      account.periodStart = periodStart.toDate();
      account.periodEnd = periodEnd.toDate();
      return this.accountRepo.save(account);
    }

    if (!account) {
      const defaultLimit =
        limitUsd ??
        (period === 'daily'
          ? this.configService.get<number>('app.budget.defaultDailyUsd', 10)
          : this.configService.get<number>('app.budget.defaultMonthlyUsd', 100));

      account = this.accountRepo.create({
        scopeType,
        scopeId,
        period,
        limitUsd: defaultLimit,
        spentUsd: 0,
        reservedUsd: 0,
        limitMode: 'soft_limit',
        periodStart: periodStart.toDate(),
        periodEnd: periodEnd.toDate(),
      });
      return this.accountRepo.save(account);
    }

    return account;
  }

  /**
   * Проверяет бюджет ДО вызова LLM.
   * estimatedCostUsd — верхняя оценка стоимости (prompt + max_output).
   */
  async checkBudget(
    tenantId: string,
    agentId: string,
    estimatedCostUsd: number,
    degradedModel = 'gpt-4o-mini',
  ): Promise<BudgetCheckResult> {
    const accounts = await Promise.all([
      this.getOrCreateAccount('tenant', tenantId, 'daily'),
      this.getOrCreateAccount('agent', agentId, 'daily'),
    ]);

    for (const account of accounts) {
      const available = Number(account.limitUsd) - Number(account.spentUsd) - Number(account.reservedUsd);
      const remaining = available;

      if (estimatedCostUsd > available) {
        if (account.limitMode === 'hard_limit') {
          this.logger.warn(
            `Бюджет исчерпан: scope=${account.scopeType}/${account.scopeId}, ` +
              `нужно=$${estimatedCostUsd.toFixed(4)}, доступно=$${available.toFixed(4)}`,
          );
          return {
            allowed: false,
            reason: `Превышен ${account.period} бюджет для ${account.scopeType} (доступно $${available.toFixed(4)})`,
            remainingUsd: available,
          };
        }

        // soft_limit: разрешаем, но предлагаем более дешёвую модель
        this.logger.warn(
          `Soft-limit бюджет: предлагаем деградацию модели для scope=${account.scopeType}/${account.scopeId}`,
        );
        return {
          allowed: true,
          reason: 'soft_limit',
          suggestedModel: degradedModel,
          remainingUsd: remaining,
        };
      }
    }

    return { allowed: true };
  }

  /**
   * Резервирует бюджет (предрезерв перед вызовом LLM).
   * Возвращает reservationId для последующего commit/release.
   */
  async reserve(
    tenantId: string,
    agentId: string,
    runId: string,
    estimatedCostUsd: number,
    model: string,
  ): Promise<string> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const accounts = await Promise.all([
        this.getOrCreateAccount('tenant', tenantId, 'daily'),
        this.getOrCreateAccount('agent', agentId, 'daily'),
      ]);

      const reservationId = `res_${Date.now()}_${Math.random().toString(36).slice(2)}`;

      for (const account of accounts) {
        // Обновляем резерв атомарно
        await queryRunner.manager
          .createQueryBuilder()
          .update(BudgetAccount)
          .set({ reservedUsd: () => `reservedUsd + ${estimatedCostUsd}` })
          .where('id = :id', { id: account.id })
          .execute();

        await queryRunner.manager.save(
          this.ledgerRepo.create({
            accountId: account.id,
            runId,
            type: 'reserve',
            amountUsd: estimatedCostUsd,
            model,
            reason: `Pre-reserve для run ${runId}`,
            metadata: { reservationId },
          }),
        );
      }

      await queryRunner.commitTransaction();
      return reservationId;
    } catch (e) {
      await queryRunner.rollbackTransaction();
      throw e;
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Фиксирует фактический расход (после успешного LLM вызова).
   */
  async commit(params: CommitBudgetParams): Promise<void> {
    const { accountId, runId, stepId, model, actualInputTokens, actualOutputTokens, actualCostUsd } = params;

    await this.dataSource.transaction(async (manager) => {
      // Освобождаем резерв и добавляем фактический расход
      await manager
        .createQueryBuilder()
        .update(BudgetAccount)
        .set({
          spentUsd: () => `spentUsd + ${actualCostUsd}`,
          // Резерв убираем отдельной release записью
        })
        .where('id = :id', { id: accountId })
        .execute();

      await manager.save(
        this.ledgerRepo.create({
          accountId,
          runId,
          stepId,
          type: 'commit',
          amountUsd: actualCostUsd,
          model,
          tokensInput: actualInputTokens,
          tokensOutput: actualOutputTokens,
          reason: `Фактический расход для run ${runId}`,
        }),
      );
    });
  }

  /**
   * Освобождает неиспользованный резерв.
   */
  async release(accountId: string, runId: string, reservedAmount: number): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager
        .createQueryBuilder()
        .update(BudgetAccount)
        .set({ reservedUsd: () => `GREATEST(0, reservedUsd - ${reservedAmount})` })
        .where('id = :id', { id: accountId })
        .execute();

      await manager.save(
        this.ledgerRepo.create({
          accountId,
          runId,
          type: 'release',
          amountUsd: reservedAmount,
          reason: `Освобождение резерва для run ${runId}`,
        }),
      );
    });
  }

  /** Текущий расход за период */
  async getUsage(scopeType: string, scopeId: string): Promise<{
    daily: BudgetAccount | null;
    monthly: BudgetAccount | null;
  }> {
    const [daily, monthly] = await Promise.all([
      this.getOrCreateAccount(scopeType, scopeId, 'daily'),
      this.getOrCreateAccount(scopeType, scopeId, 'monthly'),
    ]);
    return { daily, monthly };
  }
}
