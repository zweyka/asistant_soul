import { Module } from '@nestjs/common';
import { LlmService } from './llm.service';
import { OpenAiProvider } from './providers/openai.provider';
import { AnthropicProvider } from './providers/anthropic.provider';
import { GoogleAiProvider } from './providers/google-ai.provider';

/**
 * LlmModule — единый интерфейс к разным LLM провайдерам.
 *
 * Провайдеры: OpenAI, Anthropic Claude, Google Gemini.
 * LlmService выбирает провайдера по ModelPolicy агента и управляет:
 * - выбором модели по типу задачи
 * - fallback при ошибках
 * - нормализацией tool-calling между провайдерами
 * - подсчётом токенов и стоимости
 */
@Module({
  providers: [LlmService, OpenAiProvider, AnthropicProvider, GoogleAiProvider],
  exports: [LlmService],
})
export class LlmModule {}
