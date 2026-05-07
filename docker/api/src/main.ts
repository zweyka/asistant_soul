/**
 * Точка входа приложения AssistantSoul.
 *
 * Порядок инициализации:
 * 1. Инициализация OpenTelemetry (ДО импорта NestJS)
 * 2. Bootstrap NestJS с валидацией, Swagger и graceful shutdown
 */

// OTel ДОЛЖЕН запускаться первым, до любых других импортов
import './otel.setup';

import { NestFactory } from '@nestjs/core';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { WINSTON_MODULE_NEST_PROVIDER } from 'nest-winston';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    // Отключаем встроенный логгер — используем Winston
    bufferLogs: true,
  });

  // Подключаем Winston как логгер NestJS
  app.useLogger(app.get(WINSTON_MODULE_NEST_PROVIDER));

  const configService = app.get(ConfigService);

  // Глобальный префикс и версионирование
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  // CORS
  app.enableCors({
    origin: configService.get('NODE_ENV') === 'production' ? false : '*',
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Tenant-Id'],
  });

  // Глобальная валидация DTO
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // Глобальные фильтры и интерцепторы
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new ResponseInterceptor());

  // Swagger UI
  if (configService.get('NODE_ENV') !== 'production') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('AssistantSoul API')
      .setDescription(
        'Платформа мультиагентного ИИ с управлением инструментами, бюджетом и базой знаний',
      )
      .setVersion('1.0')
      .addBearerAuth()
      .addApiKey({ type: 'apiKey', name: 'X-Tenant-Id', in: 'header' }, 'tenant-id')
      .addTag('agents', 'Управление агентами')
      .addTag('tools', 'Управление инструментами')
      .addTag('runtime', 'Запуск агентов')
      .addTag('conversations', 'История диалогов')
      .addTag('budget', 'Управление бюджетом')
      .addTag('knowledge', 'База знаний')
      .addTag('health', 'Здоровье сервиса')
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document, {
      swaggerOptions: { persistAuthorization: true },
    });
  }

  // Graceful shutdown
  app.enableShutdownHooks();

  const port = configService.get<number>('PORT', 3000);
  await app.listen(port);

  const logger = app.get(WINSTON_MODULE_NEST_PROVIDER);
  logger.log(`🚀 AssistantSoul API запущен на http://localhost:${port}/api/v1`, 'Bootstrap');
  logger.log(`📚 Swagger доступен на http://localhost:${port}/api/docs`, 'Bootstrap');
}

bootstrap().catch((err) => {
  console.error('Ошибка запуска приложения:', err);
  process.exit(1);
});
