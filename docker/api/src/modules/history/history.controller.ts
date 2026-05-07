import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { HistoryService } from './history.service';
import { TenantId } from '../../common/decorators/tenant.decorator';

@ApiTags('conversations')
@Controller('conversations')
export class HistoryController {
  constructor(private readonly historyService: HistoryService) {}

  @Get()
  @ApiOperation({ summary: 'Список диалогов тенанта' })
  @ApiQuery({ name: 'userId', required: false })
  listConversations(@TenantId() tenantId: string, @Query('userId') userId?: string) {
    return this.historyService.listConversations(tenantId, userId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Получить диалог по ID' })
  getConversation(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.historyService.getConversation(tenantId, id);
  }

  @Get(':id/messages')
  @ApiOperation({ summary: 'Сообщения диалога' })
  @ApiQuery({ name: 'includeInternal', required: false, type: Boolean })
  getMessages(
    @Param('id') conversationId: string,
    @Query('includeInternal') includeInternal?: boolean,
  ) {
    return this.historyService.getConversationMessages(conversationId, includeInternal);
  }

  @Get(':id/runs')
  @ApiOperation({ summary: 'Запуски агентов в диалоге' })
  getRuns(@Param('id') conversationId: string) {
    return this.historyService.getConversationRuns(conversationId);
  }

  @Get('runs/:runId')
  @ApiOperation({ summary: 'Детали запуска агента (с шагами)' })
  getRun(@Param('runId') runId: string) {
    return this.historyService.getRun(runId);
  }
}
