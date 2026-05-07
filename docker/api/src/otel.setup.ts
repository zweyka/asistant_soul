/**
 * Инициализация OpenTelemetry SDK.
 *
 * ВАЖНО: этот файл должен импортироваться ПЕРВЫМ в main.ts,
 * до любых других импортов, чтобы инструментация перехватила
 * все http/mysql/redis вызовы с самого начала.
 */

import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
// NOTE: Метрики через OTLP отключены из-за version mismatch между пакетами.
// Prometheus метрики доступны через ObservabilityService на /api/v1/metrics
import { Resource } from '@opentelemetry/resources';
import { SEMRESATTRS_SERVICE_NAME, SEMRESATTRS_SERVICE_VERSION } from '@opentelemetry/semantic-conventions';

const otelEndpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT || 'http://localhost:4318';
const serviceName = process.env.OTEL_SERVICE_NAME || 'assistant-soul';

const sdk = new NodeSDK({
  resource: new Resource({
    [SEMRESATTRS_SERVICE_NAME]: serviceName,
    [SEMRESATTRS_SERVICE_VERSION]: '1.0.0',
    'deployment.environment': process.env.NODE_ENV || 'development',
  }),

  traceExporter: new OTLPTraceExporter({
    url: `${otelEndpoint}/v1/traces`,
  }),

  instrumentations: [
    getNodeAutoInstrumentations({
      // Отключаем fs инструментацию — слишком шумная
      '@opentelemetry/instrumentation-fs': { enabled: false },
      '@opentelemetry/instrumentation-http': { enabled: true },
      '@opentelemetry/instrumentation-express': { enabled: true },
      '@opentelemetry/instrumentation-mysql2': { enabled: true },
      '@opentelemetry/instrumentation-ioredis': { enabled: true },
    }),
  ],
});

// Запускаем SDK и регистрируем graceful shutdown
sdk.start();

process.on('SIGTERM', async () => {
  await sdk.shutdown();
});

export { sdk };
