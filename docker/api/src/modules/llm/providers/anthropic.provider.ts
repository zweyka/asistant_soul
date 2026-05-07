import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Anthropic from '@anthropic-ai/sdk';
import { LlmGenerateOptions, LlmGenerateResult, LlmMessage, calculateCost } from '../dto/llm.dto';

/**
 * Провайдер Anthropic Claude.
 *
 * Поддерживает прямое подключение и прокси-сервисы:
 *   ANTHROPIC_API_KEY  — ключ (от Anthropic или от прокси)
 *   ANTHROPIC_BASE_URL — базовый URL прокси
 *                        (официальный по умолчанию: https://api.anthropic.com)
 *
 * Примеры прокси:
 *   - AWS Bedrock (через proxy-совместимый адаптер)
 *   - Любой Anthropic-совместимый прокси
 *
 * Особенность Anthropic API: system prompt передаётся отдельным параметром,
 * а tool-calling имеет другой формат — всё нормализуется к LlmGenerateResult.
 */
@Injectable()
export class AnthropicProvider {
  private readonly logger = new Logger(AnthropicProvider.name);
  private readonly client: Anthropic;

  static readonly SUPPORTED_PREFIXES = ['claude-'];

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.get<string>('app.llm.anthropicApiKey');
    const baseURL = this.configService.get<string>('app.llm.anthropicBaseUrl');

    this.client = new Anthropic({
      apiKey,
      ...(baseURL ? { baseURL } : {}),
    });

    if (baseURL) {
      this.logger.log(`Anthropic провайдер использует прокси: ${baseURL}`);
    }
  }

  supports(model: string): boolean {
    return AnthropicProvider.SUPPORTED_PREFIXES.some((p) => model.startsWith(p));
  }

  async generate(options: LlmGenerateOptions): Promise<LlmGenerateResult> {
    const { model, messages, tools, maxTokens = 4096, temperature = 0.7 } = options;

    const systemMessage = messages.find((m) => m.role === 'system');
    const systemPrompt =
      typeof systemMessage?.content === 'string' ? systemMessage.content : undefined;

    const anthropicMessages = messages
      .filter((m) => m.role !== 'system')
      .map((m) => this.convertMessage(m));

    const anthropicTools = tools?.map((t) => ({
      name: t.function.name,
      description: t.function.description,
      input_schema: t.function.parameters as Anthropic.Tool['input_schema'],
    }));

    const response = await this.client.messages.create({
      model,
      max_tokens: maxTokens,
      temperature,
      system: systemPrompt,
      messages: anthropicMessages,
      ...(anthropicTools && anthropicTools.length > 0 ? { tools: anthropicTools } : {}),
    });

    const textContent = response.content
      .filter((c) => c.type === 'text')
      .map((c) => (c as Anthropic.TextBlock).text)
      .join('');

    const toolUseBlocks = response.content.filter(
      (c) => c.type === 'tool_use',
    ) as Anthropic.ToolUseBlock[];

    const costUsd = calculateCost(
      model,
      response.usage.input_tokens,
      response.usage.output_tokens,
    );

    return {
      content: textContent,
      toolCalls: toolUseBlocks.map((tb) => ({
        id: tb.id,
        type: 'function' as const,
        function: { name: tb.name, arguments: JSON.stringify(tb.input) },
      })),
      modelUsed: model,
      usage: {
        promptTokens: response.usage.input_tokens,
        completionTokens: response.usage.output_tokens,
        totalTokens: response.usage.input_tokens + response.usage.output_tokens,
        costUsd,
      },
      finishReason: response.stop_reason === 'tool_use' ? 'tool_calls' : 'stop',
    };
  }

  private convertMessage(msg: LlmMessage): Anthropic.MessageParam {
    if (msg.role === 'tool') {
      return {
        role: 'user',
        content: [
          {
            type: 'tool_result',
            tool_use_id: msg.toolCallId!,
            content: typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content),
          },
        ],
      };
    }

    if (msg.role === 'assistant' && msg.toolCalls && msg.toolCalls.length > 0) {
      return {
        role: 'assistant',
        content: [
          ...(msg.content
            ? [
                {
                  type: 'text' as const,
                  text: typeof msg.content === 'string' ? msg.content : '',
                },
              ]
            : []),
          ...msg.toolCalls.map((tc) => ({
            type: 'tool_use' as const,
            id: tc.id,
            name: tc.function.name,
            input: JSON.parse(tc.function.arguments || '{}'),
          })),
        ],
      };
    }

    return {
      role: msg.role as 'user' | 'assistant',
      content: typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content),
    };
  }
}
