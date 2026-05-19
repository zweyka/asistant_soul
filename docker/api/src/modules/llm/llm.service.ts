import { Injectable, Logger } from '@nestjs/common';
import { OpenAiProvider } from './providers/openai.provider';
import { AnthropicProvider } from './providers/anthropic.provider';
import { GoogleAiProvider } from './providers/google-ai.provider';
import { DeepSeekProvider } from './providers/deepseek.provider';
import {
  LlmGenerateOptions,
  LlmGenerateResult,
  LlmTool,
} from './dto/llm.dto';

/**
 * LlmService — единая точка входа для всех LLM вызовов.
 *
 * Отвечает за:
 * 1. Выбор провайдера по имени модели
 * 2. Fallback: если основная модель упала — пробуем следующую
 * 3. Нормализацию tool-calling между провайдерами
 * 4. Логирование всех вызовов
 */
@Injectable()
export class LlmService {
  private readonly logger = new Logger(LlmService.name);

  constructor(
    private readonly openAi: OpenAiProvider,
    private readonly anthropic: AnthropicProvider,
    private readonly googleAi: GoogleAiProvider,
    private readonly deepseek: DeepSeekProvider,
  ) {}

  /**
   * Основной метод вызова LLM.
   * @param options - параметры вызова
   * @param fallbackModels - список моделей для fallback (в порядке приоритета)
   */
  async generate(
    options: LlmGenerateOptions,
    fallbackModels: string[] = [],
  ): Promise<LlmGenerateResult> {
    const modelsToTry = [options.model, ...fallbackModels];

    for (const model of modelsToTry) {
      try {
        this.logger.debug(`LLM вызов: model=${model}, messages=${options.messages.length}`);

        const provider = this.getProvider(model);
        this.logger.debug(
          `LLM провайдер: ${provider.constructor.name}, model=${model}`,
        );
        const result = await provider.generate({ ...options, model });

        this.logger.debug(
          `LLM ответ: model=${result.modelUsed}, tokens=${result.usage.totalTokens}, cost=$${result.usage.costUsd.toFixed(6)}`,
        );

        return result;
      } catch (error) {
        this.logger.warn(
          `LLM ошибка для модели ${model}: ${error.message}. ` +
            (modelsToTry.indexOf(model) < modelsToTry.length - 1 ? 'Пробуем fallback.' : 'Fallback исчерпан.'),
        );

        if (modelsToTry.indexOf(model) === modelsToTry.length - 1) {
          throw error;
        }
      }
    }

    throw new Error('Все LLM модели недоступны');
  }

  /**
   * Конвертирует ToolDefinition из нашей БД в формат LlmTool для передачи в LLM.
   */
  toolDefinitionToLlmTool(toolDef: {
    name: string;
    description: string;
    inputSchema: Record<string, any>;
  }): LlmTool {
    return {
      type: 'function',
      function: {
        name: toolDef.name,
        description: toolDef.description,
        parameters: toolDef.inputSchema,
      },
    };
  }

  private getProvider(
    model: string,
  ): OpenAiProvider | AnthropicProvider | GoogleAiProvider | DeepSeekProvider {
    if (this.openAi.supports(model)) return this.openAi;
    if (this.anthropic.supports(model)) return this.anthropic;
    if (this.googleAi.supports(model)) return this.googleAi;
    if (this.deepseek.supports(model)) return this.deepseek;
    throw new Error(
      `Неизвестная LLM модель: ${model}. Поддерживаются: gpt-*, claude-*, gemini-*, deepseek-*`,
    );
  }
}
