import { IsString, IsObject, IsOptional, IsBoolean, IsNumber, IsEnum, Length } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateToolDto {
  @ApiProperty({ example: 'web_search' })
  @IsString()
  @Length(2, 100)
  name: string;

  @ApiProperty({ example: 'Поиск в интернете' })
  @IsString()
  displayName: string;

  @ApiProperty({ example: 'Выполняет поиск информации по запросу в интернете' })
  @IsString()
  description: string;

  @ApiProperty({ description: 'JSON Schema входных параметров' })
  @IsObject()
  inputSchema: Record<string, any>;

  @ApiProperty({ description: 'JSON Schema выходного результата' })
  @IsObject()
  outputSchema: Record<string, any>;

  @ApiPropertyOptional({ enum: ['read', 'write', 'external_call', 'money'], default: 'read' })
  @IsOptional()
  @IsEnum(['read', 'write', 'external_call', 'money'])
  sideEffectLevel?: string;

  @ApiPropertyOptional({ enum: ['local', 'http', 'mcp'], default: 'local' })
  @IsOptional()
  @IsEnum(['local', 'http', 'mcp'])
  executorType?: string;

  @ApiProperty({ description: 'Конфигурация исполнителя', example: { handlerClass: 'WebSearchExecutor' } })
  @IsObject()
  executorConfig: Record<string, any>;

  @ApiPropertyOptional({ default: 30000 })
  @IsOptional()
  @IsNumber()
  timeoutMs?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requiresConfirmation?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  retryPolicy?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateToolDto {
  @IsOptional() @IsString() displayName?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsObject() inputSchema?: Record<string, any>;
  @IsOptional() @IsObject() outputSchema?: Record<string, any>;
  @IsOptional() @IsObject() executorConfig?: Record<string, any>;
  @IsOptional() @IsNumber() timeoutMs?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsObject() retryPolicy?: Record<string, any>;
}
