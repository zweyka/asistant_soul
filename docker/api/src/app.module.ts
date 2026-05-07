/**
 * Корневой модуль приложения AssistantSoul.
 *
 * Порядок загрузки модулей важен:
 * 1. ConfigModule — конфигурация (должна быть первой)
 * 2. DatabaseModule — подключение к MySQL
 * 3. ObservabilityModule — трейсинг и метрики
 * 4. CacheModule — Redis кеш
 * 5. Доменные модули (agents, tools, budget, ...)
 */

import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bull';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { WinstonModule } from 'nest-winston';
import { CacheModule } from '@nestjs/cache-manager';
import * as winston from 'winston';

import { AgentsModule } from './modules/agents/agents.module';
import { LlmModule } from './modules/llm/llm.module';
import { ToolsModule } from './modules/tools/tools.module';
import { PolicyModule } from './modules/policy/policy.module';
import { RuntimeModule } from './modules/runtime/runtime.module';
import { DelegationModule } from './modules/delegation/delegation.module';
import { BudgetModule } from './modules/budget/budget.module';
import { HistoryModule } from './modules/history/history.module';
import { KnowledgeModule } from './modules/knowledge/knowledge.module';
import { ObservabilityModule } from './modules/observability/observability.module';
import { HealthModule } from './modules/health/health.module';

import { databaseConfig } from './database/database.config';
import { appConfig } from './common/config/app.config';

@Module({
  imports: [
    // --- Конфигурация ---
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
      load: [appConfig],
      cache: true,
    }),

    // --- Логгирование (Winston) ---
    WinstonModule.forRootAsync({
      useFactory: (configService: ConfigService) => ({
        transports: [
          new winston.transports.Console({
            level: configService.get('NODE_ENV') === 'production' ? 'info' : 'debug',
            format: winston.format.combine(
              winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
              winston.format.colorize(),
              winston.format.printf(({ timestamp, level, message, context, trace, ...meta }) => {
                const ctx = context ? `[${context}] ` : '';
                const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
                return `${timestamp} ${level}: ${ctx}${message}${metaStr}${trace ? `\n${trace}` : ''}`;
              }),
            ),
          }),
          // В production добавляем JSON-логи в файл
          ...(configService.get('NODE_ENV') === 'production'
            ? [
                new winston.transports.File({
                  filename: 'logs/error.log',
                  level: 'error',
                  format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
                }),
                new winston.transports.File({
                  filename: 'logs/combined.log',
                  format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
                }),
              ]
            : []),
        ],
      }),
      inject: [ConfigService],
    }),

    // --- MySQL через TypeORM ---
    TypeOrmModule.forRootAsync({
      useFactory: databaseConfig,
      inject: [ConfigService],
    }),

    // --- Redis очереди (BullMQ) ---
    BullModule.forRootAsync({
      useFactory: (configService: ConfigService) => ({
        redis: {
          host: configService.get('REDIS_HOST', 'localhost'),
          port: configService.get<number>('REDIS_PORT', 6379),
          password: configService.get('REDIS_PASSWORD') || undefined,
        },
        defaultJobOptions: {
          removeOnComplete: 100,
          removeOnFail: 50,
          attempts: 3,
          backoff: { type: 'exponential', delay: 2000 },
        },
      }),
      inject: [ConfigService],
    }),

    // --- Redis кеш ---
    CacheModule.registerAsync({
      isGlobal: true,
      useFactory: (configService: ConfigService) => ({
        store: 'ioredis',
        host: configService.get('REDIS_HOST', 'localhost'),
        port: configService.get<number>('REDIS_PORT', 6379),
        password: configService.get('REDIS_PASSWORD') || undefined,
        ttl: 60 * 5, // 5 минут по умолчанию
      }),
      inject: [ConfigService],
    }),

    // --- Event bus ---
    EventEmitterModule.forRoot({
      wildcard: true,
      delimiter: '.',
      maxListeners: 20,
    }),

    // --- Cron задачи ---
    ScheduleModule.forRoot(),

    // --- Доменные модули ---
    ObservabilityModule,
    LlmModule,
    AgentsModule,
    ToolsModule,
    PolicyModule,
    BudgetModule,
    HistoryModule,
    RuntimeModule,
    DelegationModule,
    KnowledgeModule,
    HealthModule,
  ],
})
export class AppModule {}
