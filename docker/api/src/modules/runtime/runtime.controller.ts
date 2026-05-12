import { Controller, Post, Body, Param } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { RuntimeService } from './runtime.service';
import { HistoryService } from '../history/history.service';
import { AgentsService } from '../agents/agents.service';
import { StartConversationDto, SendMessageDto } from './dto/runtime.dto';
import { TenantId } from '../../common/decorators/tenant.decorator';

/**
 * RuntimeController — точка входа для запуска агентов.
 *
 * POST /api/v1/runtime/start — начать новый диалог с агентом
 * POST /api/v1/runtime/conversations/:id/messages — отправить сообщение в диалог
 */
@ApiTags('runtime')
@Controller('runtime')
export class RuntimeController {
  constructor(
    private readonly runtimeService: RuntimeService,
    private readonly historyService: HistoryService,
    private readonly agentsService: AgentsService,
  ) {}

  @Post('start')
  @ApiOperation({
    summary: 'Начать новый диалог с агентом',
    description: 'Создаёт новый диалог и запускает агента для ответа на первое сообщение',
  })
  async startConversation(@TenantId() tenantId: string, @Body() dto: StartConversationDto) {
    const agent = await this.agentsService.findBySlug(tenantId, dto.agentSlug);
    const conversation = await this.historyService.createConversation(tenantId, {
      userId: dto.userId,
      channel: 'web',
      primaryAgentId: agent.id,
      metadata: { ...dto.metadata, agentSlug: dto.agentSlug },
    });

    // Запускаем агента
    const result = await this.runtimeService.run({
      tenantId,
      agentSlug: dto.agentSlug,
      conversationId: conversation.id,
      userMessage: dto.message,
    });

    return {
      conversationId: conversation.id,
      runId: result.runId,
      reply: result.result,
      usage: {
        tokensUsed: result.tokensUsed,
        costUsd: result.costUsd,
      },
      durationMs: result.durationMs,
    };
  }

  @Post('conversations/:conversationId/messages')
  @ApiOperation({
    summary: 'Отправить сообщение в существующий диалог',
    description: 'Продолжает диалог, сохраняя историю и контекст',
  })
  async sendMessage(
    @TenantId() tenantId: string,
    @Param('conversationId') conversationId: string,
    @Body() dto: SendMessageDto,
  ) {
    // Проверяем что диалог существует
    const conversation = await this.historyService.getConversation(tenantId, conversationId);

    const result = await this.runtimeService.run({
      tenantId,
      agentId: conversation.primaryAgentId,
      conversationId,
      userMessage: dto.message,
    });

    return {
      conversationId,
      runId: result.runId,
      reply: result.result,
      usage: {
        tokensUsed: result.tokensUsed,
        costUsd: result.costUsd,
      },
      durationMs: result.durationMs,
    };
  }
}
