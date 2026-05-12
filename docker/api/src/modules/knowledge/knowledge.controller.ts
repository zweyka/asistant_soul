import {
  Controller,
  Post,
  Body,
  Param,
  Get,
  Put,
  Delete,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Query,
  DefaultValuePipe,
  ParseIntPipe,
} from '@nestjs/common';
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

class UpdateSourceDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsObject() indexingConfig?: Record<string, any>;
}

@ApiTags('knowledge')
@Controller('knowledge')
export class KnowledgeController {
  constructor(private readonly knowledgeService: KnowledgeService) {}

  @Get('sources')
  @ApiOperation({ summary: 'Получить список источников знаний' })
  listSources(@TenantId() tenantId: string) {
    return this.knowledgeService.listSources(tenantId);
  }

  @Get('sources/:id')
  @ApiOperation({ summary: 'Получить источник знаний по ID' })
  async getSource(@TenantId() tenantId: string, @Param('id') id: string) {
    const source = await this.knowledgeService.getSource(tenantId, id);
    if (!source) {
      throw new NotFoundException(`Источник знаний ${id} не найден`);
    }
    return source;
  }

  @Get('sources/:id/chunks')
  @ApiOperation({ summary: 'Получить чанки источника знаний (с пагинацией)' })
  async getSourceChunks(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit: number,
    @Query('offset', new DefaultValuePipe(0), ParseIntPipe) offset: number,
  ) {
    const source = await this.knowledgeService.getSource(tenantId, id);
    if (!source) {
      throw new NotFoundException(`Источник знаний ${id} не найден`);
    }
    return this.knowledgeService.listSourceChunks(tenantId, id, Math.min(limit, 500), offset);
  }

  @Get('sources/:id/content')
  @ApiOperation({ summary: 'Получить полный склеенный контент источника' })
  async getSourceContent(@TenantId() tenantId: string, @Param('id') id: string) {
    const content = await this.knowledgeService.getSourceContent(tenantId, id);
    if (content === null) {
      throw new NotFoundException(`Источник знаний ${id} не найден`);
    }
    return { sourceId: id, content };
  }

  @Post('sources')
  @ApiOperation({ summary: 'Создать источник знаний' })
  createSource(@TenantId() tenantId: string, @Body() dto: CreateSourceDto) {
    return this.knowledgeService.createSource(tenantId, dto);
  }

  @Put('sources/:id')
  @ApiOperation({ summary: 'Обновить источник знаний' })
  async updateSource(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() dto: UpdateSourceDto,
  ) {
    const source = await this.knowledgeService.updateSource(tenantId, id, dto);
    if (!source) {
      throw new NotFoundException(`Источник знаний ${id} не найден`);
    }
    return source;
  }

  @Delete('sources/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Удалить источник знаний' })
  async deleteSource(@TenantId() tenantId: string, @Param('id') id: string) {
    const removed = await this.knowledgeService.removeSource(tenantId, id);
    if (!removed) {
      throw new NotFoundException(`Источник знаний ${id} не найден`);
    }
  }

  @Post('sources/:id/index')
  @ApiOperation({ summary: 'Проиндексировать текстовый контент' })
  indexText(@Param('id') id: string, @Body() dto: IndexTextDto) {
    return this.knowledgeService.indexText(id, dto.text);
  }
}
