import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { BudgetService } from './budget.service';
import { TenantId } from '../../common/decorators/tenant.decorator';

@ApiTags('budget')
@Controller('budget')
export class BudgetController {
  constructor(private readonly budgetService: BudgetService) {}

  @Get('usage')
  @ApiOperation({ summary: 'Текущий расход бюджета тенанта' })
  getUsage(@TenantId() tenantId: string) {
    return this.budgetService.getUsage('tenant', tenantId);
  }

  @Get('agents/:agentId/usage')
  @ApiOperation({ summary: 'Текущий расход бюджета агента' })
  getAgentUsage(@Param('agentId') agentId: string) {
    return this.budgetService.getUsage('agent', agentId);
  }
}
