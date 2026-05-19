import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { LlmGenerateOptions, LlmGenerateResult, calculateCost } from '../dto/llm.dto';

/**
 * Провайдер DeepSeek (OpenAI-compatible API).
 *
 *   DEEPSEEK_API_KEY  — ключ API
 *   DEEPSEEK_BASE_URL — базовый URL (по умолчанию https://api.deepseek.com)
 *
 * Модели: deepseek-chat, deepseek-reasoner и другие с префиксом deepseek-
 */
@Injectable()
export class DeepSeekProvider {
  private readonly logger = new Logger(DeepSeekProvider.name);
  private readonly client: OpenAI;

  static readonly SUPPORTED_PREFIXES = ['deepseek-'];
  private static readonly DEFAULT_BASE_URL = 'https://api.deepseek.com';

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.get<string>('app.llm.deepseekApiKey');
    const baseURL =
      this.configService.get<string>('app.llm.deepseekBaseUrl') ||
      DeepSeekProvider.DEFAULT_BASE_URL;

    this.client = new OpenAI({ apiKey, baseURL });

    this.logger.log(`DeepSeek провайдер: ${baseURL}`);
  }

  supports(model: string): boolean {
    return DeepSeekProvider.SUPPORTED_PREFIXES.some((p) => model.startsWith(p));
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
