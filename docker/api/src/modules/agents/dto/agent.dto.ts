import { IsString, IsBoolean, IsOptional, IsObject, IsArray, Length } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateAgentDto {
  @ApiProperty({ example: 'manager-agent', description: 'Уникальный slug агента (snake-case)' })
  @IsString()
  @Length(2, 100)
  slug: string;

  @ApiProperty({ example: 'Агент-менеджер' })
  @IsString()
  @Length(2, 200)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({
    description: 'Идентичность агента: персонаж, стиль, система-промпт',
    example: {
      persona: 'Опытный менеджер проектов',
      communicationStyle: 'formal',
      language: 'ru',
      responseFormat: 'markdown',
      systemPrompt: 'Ты — опытный менеджер...',
    },
  })
  @IsObject()
  identity: {
    persona?: string;
    communicationStyle?: 'formal' | 'friendly' | 'technical' | 'creative';
    language?: string;
    responseFormat?: 'prose' | 'markdown' | 'json';
    systemPrompt: string;
    promptFragments?: string[];
  };

  @ApiProperty({
    description: 'Политика выбора LLM модели',
    example: {
      preferredModel: 'gpt-4o',
      fallbackModels: ['claude-3-5-sonnet-20241022', 'gemini-1.5-pro'],
      maxTokens: 4096,
      temperature: 0.7,
    },
  })
  @IsObject()
  modelPolicy: {
    preferredModel: string;
    fallbackModels?: string[];
    maxTokens?: number;
    temperature?: number;
    taskModelMap?: Record<string, string>;
  };

  @ApiPropertyOptional({ type: [String], description: 'UUID разрешённых tools' })
  @IsOptional()
  @IsArray()
  toolIds?: string[];

  @ApiPropertyOptional({ type: [String], description: 'UUID источников знаний' })
  @IsOptional()
  @IsArray()
  knowledgeSourceIds?: string[];

  @ApiPropertyOptional({ description: 'Политика маршрутизации' })
  @IsOptional()
  @IsObject()
  routingPolicy?: Record<string, any>;

  @ApiPropertyOptional({ description: 'Политика памяти' })
  @IsOptional()
  @IsObject()
  memoryPolicy?: {
    shortTermTurns?: number;
    longTermEnabled?: boolean;
    longTermTtlDays?: number;
  };

  @ApiPropertyOptional({
    description: 'Политика многоагентного взаимодействия',
    example: {
      role: 'supervisor',
      canDelegateTo: ['copywriter-agent', 'designer-agent'],
      maxDelegationDepth: 2,
      maxRevisionCycles: 2,
    },
  })
  @IsOptional()
  @IsObject()
  collaborationPolicy?: {
    role?: 'supervisor' | 'worker' | 'standalone';
    canDelegateTo?: string[];
    maxDelegationDepth?: number;
    maxRevisionCycles?: number;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  safetyPolicy?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateAgentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  identity?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  modelPolicy?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  toolIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  knowledgeSourceIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  routingPolicy?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  memoryPolicy?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  collaborationPolicy?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  safetyPolicy?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}
