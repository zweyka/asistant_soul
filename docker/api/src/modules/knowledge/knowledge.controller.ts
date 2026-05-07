import { Controller, Post, Body, Param } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { KnowledgeService } from './knowledge.service';
import { TenantId } from '../../common/decorators/tenant.decorator';
import { IsString, IsOptional, IsObject } from 'class-validator';

class CreateSourceDto {
  @IsString() name: string;
  @IsOptional() @IsString() description?: string;
  @IsString() sourceType: 'text' | 'file' | 'url';
  @IsObject() sourceConfig: Record<string, any>;
  @IsOptional() @IsObject() indexingConfig?: Record<string, any>;
}

class IndexTextDto {
  @IsString() text: string;
}

@ApiTags('knowledge')
@Controller('knowledge')
export class KnowledgeController {
  constructor(private readonly knowledgeService: KnowledgeService) {}

  @Post('sources')
  @ApiOperation({ summary: 'Создать источник знаний' })
  createSource(@TenantId() tenantId: string, @Body() dto: CreateSourceDto) {
    return this.knowledgeService.createSource(tenantId, dto);
  }

  @Post('sources/:id/index')
  @ApiOperation({ summary: 'Проиндексировать текстовый контент' })
  indexText(@Param('id') id: string, @Body() dto: IndexTextDto) {
    return this.knowledgeService.indexText(id, dto.text);
  }
}
