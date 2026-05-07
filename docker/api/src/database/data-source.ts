/**
 * TypeORM DataSource для CLI (миграции).
 * Используется командами migration:generate, migration:run, migration:revert.
 */

import 'reflect-metadata';
import * as dotenv from 'dotenv';
import { DataSource } from 'typeorm';

dotenv.config();

export const AppDataSource = new DataSource({
  type: 'mysql',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '3306', 10),
  username: process.env.DB_USERNAME || 'assistant',
  password: process.env.DB_PASSWORD || 'assistant_secret',
  database: process.env.DB_DATABASE || 'assistant_soul',
  entities: ['src/**/*.entity.ts'],
  migrations: ['src/database/migrations/*.ts'],
  synchronize: false,
  charset: 'utf8mb4',
  timezone: '+00:00',
});
