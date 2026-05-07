import { Module } from '@nestjs/common';
import { ObservabilityService } from './observability.service';
import { MetricsController } from './metrics.controller';

/**
 * ObservabilityModule — Prometheus метрики и OTel интеграция.
 *
 * Экспортирует ObservabilityService для использования в RuntimeModule.
 * Предоставляет /api/v1/metrics endpoint для Prometheus scraping.
 */
@Module({
  controllers: [MetricsController],
  providers: [ObservabilityService],
  exports: [ObservabilityService],
})
export class ObservabilityModule {}
