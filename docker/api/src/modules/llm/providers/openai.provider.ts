import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { LlmGenerateOptions, LlmGenerateResult, calculateCost } from '../dto/llm.dto';

/**
 * Провайдер OpenAI.
 *
 * Поддерживает прямое подключение и прокси-сервисы:
 *   OPENAI_API_KEY  — ключ (от OpenAI или от прокси)
 *   OPENAI_BASE_URL — базовый URL (если не задан — официальный api.openai.com)
 *
 * Примеры прокси, совместимых с OpenAI API:
 *   - OpenRouter:  https://openrouter.ai/api/v1
 *   - Azure OpenAI: https://<resource>.openai.azure.com/openai/deployments/<model>
 *   - LiteLLM:     http://localhost:4000
 *   - Any OpenAI-compatible proxy
 *
 * Через baseURL можно использовать модели любого провайдера (Anthropic, Google и др.),
 * если прокси предоставляет единый OpenAI-совместимый endpoint.
 */
@Injectable()
export class OpenAiProvider {
  private readonly logger = new Logger(OpenAiProvider.name);
  private readonly client: OpenAI;

  static readonly SUPPORTED_PREFIXES = ['gpt-', 'o1', 'o3'];

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.get<string>('app.llm.openaiApiKey');
    const baseURL = this.configService.get<string>('app.llm.openaiBaseUrl');

    this.client = new OpenAI({
      apiKey,
      ...(baseURL ? { baseURL } : {}),
    });

    if (baseURL) {
      this.logger.log(`OpenAI провайдер использует прокси: ${baseURL}`);
    }
  }

  supports(model: string): boolean {
    return OpenAiProvider.SUPPORTED_PREFIXES.some((p) => model.startsWith(p));
  }

  async generate(options: LlmGenerateOptions): Promise<LlmGenerateResult> {
    const {
      model,
      messages,
      tools,
      maxTokens = 4096,
      temperature = 0.7,
      stopSequences,
      responseSchema,
    } = options;

    const openaiMessages = messages.map((m) => ({
      role: m.role as any,
      content: typeof m.content === 'string' ? m.content : JSON.stringify(m.content),
      ...(m.toolCallId ? { tool_call_id: m.toolCallId } : {}),
      ...(m.toolCalls ? { tool_calls: m.toolCalls } : {}),
    }));

    const requestParams: OpenAI.Chat.ChatCompletionCreateParams = {
      model,
      messages: openaiMessages,
      max_tokens: maxTokens,
      temperature,
      ...(stopSequences ? { stop: stopSequences } : {}),
      ...(tools && tools.length > 0 ? { tools, tool_choice: 'auto' } : {}),
      ...(responseSchema
        ? {
            response_format: {
              type: 'json_schema',
              json_schema: { name: 'response', schema: responseSchema, strict: true },
            },
          }
        : {}),
    };

    const response = await this.client.chat.completions.create(requestParams);
    const choice = response.choices[0];
    const usage = response.usage!;

    const costUsd = calculateCost(model, usage.prompt_tokens, usage.completion_tokens);

    return {
      content: choice.message.content || '',
      toolCalls: choice.message.tool_calls?.map((tc) => ({
        id: tc.id,
        type: 'function' as const,
        function: { name: tc.function.name, arguments: tc.function.arguments },
      })),
      modelUsed: model,
      usage: {
        promptTokens: usage.prompt_tokens,
        completionTokens: usage.completion_tokens,
        totalTokens: usage.total_tokens,
        costUsd,
      },
      finishReason:
        choice.finish_reason === 'tool_calls'
          ? 'tool_calls'
          : choice.finish_reason === 'length'
            ? 'length'
            : 'stop',
    };
  }
}
