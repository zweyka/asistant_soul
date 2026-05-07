import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BudgetService } from './budget.service';
import { BudgetController } from './budget.controller';
import { BudgetAccount } from './entities/budget-account.entity';
import { BudgetLedger } from './entities/budget-ledger.entity';

/**
 * BudgetModule — контроль расходов LLM.
 *
 * Экспортирует BudgetService для использования в RuntimeModule.
 */
@Module({
  imports: [TypeOrmModule.forFeature([BudgetAccount, BudgetLedger])],
  controllers: [BudgetController],
  providers: [BudgetService],
  exports: [BudgetService],
})
export class BudgetModule {}
