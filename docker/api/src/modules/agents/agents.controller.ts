import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiParam } from '@nestjs/swagger';
import { AgentsService } from './agents.service';
import { CreateAgentDto, UpdateAgentDto } from './dto/agent.dto';
import { TenantId } from '../../common/decorators/tenant.decorator';

@ApiTags('agents')
@Controller('agents')
export class AgentsController {
  constructor(private readonly agentsService: AgentsService) {}

  @Post()
  @ApiOperation({ summary: 'Создать нового агента' })
  create(@TenantId() tenantId: string, @Body() dto: CreateAgentDto) {
    return this.agentsService.create(tenantId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Список всех агентов тенанта' })
  findAll(@TenantId() tenantId: string) {
    return this.agentsService.findAll(tenantId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Получить агента по ID' })
  @ApiParam({ name: 'id', description: 'UUID агента' })
  findOne(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.agentsService.findOne(tenantId, id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Обновить агента' })
  update(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() dto: UpdateAgentDto,
  ) {
    return this.agentsService.update(tenantId, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Удалить агента (soft delete)' })
  remove(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.agentsService.remove(tenantId, id);
  }
}
