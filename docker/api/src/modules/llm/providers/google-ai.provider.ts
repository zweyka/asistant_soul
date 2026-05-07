import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenerativeAI } from '@google/generative-ai';
import OpenAI from 'openai';
import { LlmGenerateOptions, LlmGenerateResult, calculateCost } from '../dto/llm.dto';

/**
 * Провайдер Google Gemini.
 *
 * Поддерживает два режима:
 *
 * 1. Прямое подключение к Google AI (GOOGLE_AI_API_KEY задан, GOOGLE_AI_BASE_URL не задан):
 *    Использует официальный Google Generative AI SDK.
 *
 * 2. Прокси через OpenAI-совместимый endpoint (GOOGLE_AI_BASE_URL задан):
 *    Многие прокси (LiteLLM, OpenRouter, etc.) выставляют Gemini-модели
 *    через OpenAI-совместимый API. В этом случае используем OpenAI клиент
 *    с baseURL прокси — это проще и надёжнее.
 *
 * Переменные окружения:
 *   GOOGLE_AI_API_KEY   — ключ (от Google или от прокси)
 *   GOOGLE_AI_BASE_URL  — URL прокси (если используется)
 */
@Injectable()
export class GoogleAiProvider {
  private readonly logger = new Logger(GoogleAiProvider.name);

  // Режим 1: официальный Google SDK
  private readonly nativeClient: GoogleGenerativeAI | null = null;
  // Режим 2: через OpenAI-совместимый прокси
  private readonly proxyClient: OpenAI | null = null;

  static readonly SUPPORTED_PREFIXES = ['gemini-'];

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.get<string>('app.llm.googleAiApiKey') || '';
    const baseURL = this.configService.get<string>('app.llm.googleAiBaseUrl');

    if (baseURL) {
      // Режим прокси: используем OpenAI-совместимый клиент
      this.proxyClient = new OpenAI({ apiKey, baseURL });
      this.logger.log(`Google AI провайдер использует прокси (OpenAI-compatible): ${baseURL}`);
    } else {
      // Прямое подключение через официальный SDK
      this.nativeClient = new GoogleGenerativeAI(apiKey);
      this.logger.log(`Google AI провайдер использует официальный endpoint`);
    }
  }

  supports(model: string): boolean {
    return GoogleAiProvider.SUPPORTED_PREFIXES.some((p) => model.startsWith(p));
  }

  async generate(options: LlmGenerateOptions): Promise<LlmGenerateResult> {
    return this.proxyClient
      ? this.generateViaProxy(options)
      : this.generateNative(options);
  }

  // -------------------------------------------------------
  // Режим 1: официальный Google Generative AI SDK
  // -------------------------------------------------------
  private async generateNative(options: LlmGenerateOptions): Promise<LlmGenerateResult> {
    const { model, messages, tools, maxTokens = 4096, temperature = 0.7 } = options;

    const systemMessage = messages.find((m) => m.role === 'system');
    const systemInstruction =
      typeof systemMessage?.content === 'string' ? systemMessage.content : undefined;

    const geminiModel = this.nativeClient!.getGenerativeModel({
      model,
      systemInstruction,
      generationConfig: { maxOutputTokens: maxTokens, temperature },
      ...(tools && tools.length > 0
        ? {
            tools: [
              {
                functionDeclarations: tools.map((t) => ({
                  name: t.function.name,
                  description: t.function.description,
                  parameters: t.function.parameters as any,
                })),
              },
            ],
          }
        : {}),
    });

    const history = messages
      .filter((m) => m.role !== 'system' && m.role !== 'user')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: typeof m.content === 'string' ? m.content : JSON.stringify(m.content) }],
      }));

    const lastUserMessage = [...messages].reverse().find((m) => m.role === 'user');
    const userText =
      typeof lastUserMessage?.content === 'string'
        ? lastUserMessage.content
        : JSON.stringify(lastUserMessage?.content || '');

    const chat = geminiModel.startChat({ history });
    const result = await chat.sendMessage(userText);
    const response = result.response;

    const textParts = response.candidates?.[0]?.content?.parts || [];
    const textContent = textParts
      .filter((p) => p.text)
      .map((p) => p.text)
      .join('');

    const funcCalls = textParts.filter((p) => p.functionCall);
    const toolCalls = funcCalls.map((p, i) => ({
      id: `call_gemini_${i}`,
      type: 'function' as const,
      function: {
        name: p.functionCall!.name,
        arguments: JSON.stringify(p.functionCall!.args || {}),
      },
    }));

    const usageMetadata = response.usageMetadata;
    const promptTokens = usageMetadata?.promptTokenCount || 0;
    const completionTokens = usageMetadata?.candidatesTokenCount || 0;

    return {
      content: textContent,
      toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
      modelUsed: model,
      usage: {
        promptTokens,
        completionTokens,
        totalTokens: promptTokens + completionTokens,
        costUsd: calculateCost(model, promptTokens, completionTokens),
      },
      finishReason: funcCalls.length > 0 ? 'tool_calls' : 'stop',
    };
  }

  // -------------------------------------------------------
  // Режим 2: прокси через OpenAI-совместимый endpoint
  // -------------------------------------------------------
  private async generateViaProxy(options: LlmGenerateOptions): Promise<LlmGenerateResult> {
    const { model, messages, tools, maxTokens = 4096, temperature = 0.7 } = options;

    const openaiMessages = messages.map((m) => ({
      role: m.role as any,
      content: typeof m.content === 'string' ? m.content : JSON.stringify(m.content),
      ...(m.toolCallId ? { tool_call_id: m.toolCallId } : {}),
      ...(m.toolCalls ? { tool_calls: m.toolCalls } : {}),
    }));

    const response = await this.proxyClient!.chat.completions.create({
      model,
      messages: openaiMessages,
      max_tokens: maxTokens,
      temperature,
      ...(tools && tools.length > 0 ? { tools, tool_choice: 'auto' } : {}),
    });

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
