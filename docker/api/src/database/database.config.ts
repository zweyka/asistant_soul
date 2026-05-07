import { ConfigService } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';

/**
 * Конфигурация TypeORM для MySQL.
 * Entities подключаются через autoLoadEntities, чтобы каждый модуль
 * регистрировал свои entity независимо через forFeature().
 */
export const databaseConfig = (configService: ConfigService): TypeOrmModuleOptions => ({
  type: 'mysql',
  host: configService.get('DB_HOST', 'localhost'),
  port: configService.get<number>('DB_PORT', 3306),
  username: configService.get('DB_USERNAME', 'assistant'),
  password: configService.get('DB_PASSWORD', 'assistant_secret'),
  database: configService.get('DB_DATABASE', 'assistant_soul'),
  // autoLoadEntities — TypeORM сам соберет все entity, зарегистрированные через forFeature()
  autoLoadEntities: true,
  // synchronize: true ТОЛЬКО для разработки; в production используем миграции
  synchronize: configService.get('DB_SYNC', 'false') === 'true',
  logging: configService.get('DB_LOGGING', 'false') === 'true',
  charset: 'utf8mb4',
  timezone: '+00:00',
  // Connection pool
  extra: {
    connectionLimit: 10,
    waitForConnections: true,
    queueLimit: 0,
  },
});
