import { registerAs } from '@nestjs/config';

export const appConfig = registerAs('app', () => ({
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3000', 10),
  name: process.env.APP_NAME || 'AssistantSoul',

  budget: {
    defaultDailyUsd: parseFloat(process.env.DEFAULT_DAILY_BUDGET_USD || '10.00'),
    defaultMonthlyUsd: parseFloat(process.env.DEFAULT_MONTHLY_BUDGET_USD || '100.00'),
    defaultPerRequestUsd: parseFloat(process.env.DEFAULT_PER_REQUEST_BUDGET_USD || '0.50'),
  },

  llm: {
    // --- OpenAI / OpenAI-совместимый прокси ---
    // Если задан OPENAI_BASE_URL — используется как baseURL клиента
    // (например: https://proxy.example.com/v1)
    openaiApiKey: process.env.OPENAI_API_KEY,
    openaiBaseUrl: process.env.OPENAI_BASE_URL || undefined,

    // --- Anthropic / Anthropic-совместимый прокси ---
    anthropicApiKey: process.env.ANTHROPIC_API_KEY,
    anthropicBaseUrl: process.env.ANTHROPIC_BASE_URL || undefined,

    // --- Google Gemini / совместимый прокси ---
    // Примечание: Google SDK поддерживает только официальный endpoint,
    // поэтому для прокси используем OpenAI-совместимый адаптер (если прокси его предоставляет)
    googleAiApiKey: process.env.GOOGLE_AI_API_KEY,
    googleAiBaseUrl: process.env.GOOGLE_AI_BASE_URL || undefined,

    // --- DeepSeek (OpenAI-compatible API) ---
    deepseekApiKey: process.env.DEEPSEEK_API_KEY,
    deepseekBaseUrl: process.env.DEEPSEEK_BASE_URL || undefined,
  },

  otel: {
    endpoint: process.env.OTEL_EXPORTER_OTLP_ENDPOINT || 'http://localhost:4318',
    serviceName: process.env.OTEL_SERVICE_NAME || 'assistant-soul',
  },
}));
