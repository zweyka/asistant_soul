/**
 * Нормализованные типы для работы с LLM.
 * Все провайдеры приводятся к единому интерфейсу.
 */

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | LlmContentPart[];
  /** Для role=tool: ID вызова инструмента */
  toolCallId?: string;
  /** Для role=assistant с вызовом tool */
  toolCalls?: LlmToolCall[];
}

export interface LlmContentPart {
  type: 'text' | 'image_url';
  text?: string;
  imageUrl?: { url: string };
}

export interface LlmToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string; // JSON строка
  };
}

export interface LlmTool {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, any>; // JSON Schema
  };
}

export interface LlmGenerateOptions {
  model: string;
  messages: LlmMessage[];
  tools?: LlmTool[];
  /** Если задан — LLM вернёт JSON по этой схеме */
  responseSchema?: Record<string, any>;
  maxTokens?: number;
  temperature?: number;
  stopSequences?: string[];
  stream?: boolean;
}

export interface LlmGenerateResult {
  content: string;
  toolCalls?: LlmToolCall[];
  /** Модель которая реально ответила (может отличаться при fallback) */
  modelUsed: string;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    costUsd: number;
  };
  finishReason: 'stop' | 'tool_calls' | 'length' | 'error';
}

/** Известные модели с ценами (USD за 1K токенов) */
export const MODEL_PRICING: Record<string, { inputPer1k: number; outputPer1k: number }> = {
  // OpenAI
  'gpt-4o': { inputPer1k: 0.005, outputPer1k: 0.015 },
  'gpt-4o-mini': { inputPer1k: 0.00015, outputPer1k: 0.0006 },
  'gpt-4-turbo': { inputPer1k: 0.01, outputPer1k: 0.03 },
  'gpt-3.5-turbo': { inputPer1k: 0.0005, outputPer1k: 0.0015 },
  'o3-mini': { inputPer1k: 0.0011, outputPer1k: 0.0044 },
  // Anthropic
  'claude-3-5-sonnet-20241022': { inputPer1k: 0.003, outputPer1k: 0.015 },
  'claude-3-5-haiku-20241022': { inputPer1k: 0.0008, outputPer1k: 0.004 },
  'claude-3-opus-20240229': { inputPer1k: 0.015, outputPer1k: 0.075 },
  // Google
  'gemini-1.5-pro': { inputPer1k: 0.00125, outputPer1k: 0.005 },
  'gemini-1.5-flash': { inputPer1k: 0.000075, outputPer1k: 0.0003 },
  'gemini-2.0-flash': { inputPer1k: 0.0001, outputPer1k: 0.0004 },
  // DeepSeek
  'deepseek-chat': { inputPer1k: 0.00027, outputPer1k: 0.0011 },
  'deepseek-reasoner': { inputPer1k: 0.00055, outputPer1k: 0.00219 },
};

export function calculateCost(model: string, inputTokens: number, outputTokens: number): number {
  const pricing = MODEL_PRICING[model];
  if (!pricing) return 0;
  return (inputTokens * pricing.inputPer1k) / 1000 + (outputTokens * pricing.outputPer1k) / 1000;
}
