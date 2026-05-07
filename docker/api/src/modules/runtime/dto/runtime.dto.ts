import { IsString, IsOptional, IsObject, Length } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class StartConversationDto {
  @ApiProperty({ example: 'manager-agent', description: 'Slug агента' })
  @IsString()
  agentSlug: string;

  @ApiProperty({ example: 'Нужен лендинг для нового продукта' })
  @IsString()
  @Length(1, 10000)
  message: string;

  @ApiPropertyOptional({ example: 'user_123' })
  @IsOptional()
  @IsString()
  userId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class SendMessageDto {
  @ApiProperty({ example: 'Добавь кнопку CTA красного цвета' })
  @IsString()
  @Length(1, 10000)
  message: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}
