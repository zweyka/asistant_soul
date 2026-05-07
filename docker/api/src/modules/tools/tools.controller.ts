import { Controller, Get, Post, Put, Delete, Body, Param, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { ToolsService } from './tools.service';
import { CreateToolDto, UpdateToolDto } from './dto/tool.dto';
import { TenantId } from '../../common/decorators/tenant.decorator';

@ApiTags('tools')
@Controller('tools')
export class ToolsController {
  constructor(private readonly toolsService: ToolsService) {}

  @Post()
  @ApiOperation({ summary: 'Создать инструмент' })
  create(@TenantId() tenantId: string, @Body() dto: CreateToolDto) {
    return this.toolsService.create(tenantId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Список инструментов тенанта' })
  findAll(@TenantId() tenantId: string) {
    return this.toolsService.findAll(tenantId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Получить инструмент по ID' })
  findOne(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.toolsService.findOne(tenantId, id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Обновить инструмент' })
  update(@TenantId() tenantId: string, @Param('id') id: string, @Body() dto: UpdateToolDto) {
    return this.toolsService.update(tenantId, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Удалить инструмент' })
  remove(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.toolsService.remove(tenantId, id);
  }
}
