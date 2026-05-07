import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

/**
 * ToolDefinition — декларативное описание инструмента (функции).
 *
 * Инструмент — это атомарная функция, которую агент может вызвать.
 * Может быть локальным (код в проекте) или удалённым (HTTP/gRPC).
 *
 * Пример описания tool в JSON:
 * {
 *   name: "search_web",
 *   description: "Ищет информацию в интернете",
 *   inputSchema: { type: "object", properties: { query: { type: "string" } } },
 *   outputSchema: { type: "object", properties: { results: { type: "array" } } },
 *   sideEffectLevel: "read",
 *   executorType: "local",
 *   executorConfig: { handlerClass: "WebSearchExecutor" }
 * }
 */
@Entity('tool_definitions')
@Index(['tenantId', 'name'], { unique: true })
export class ToolDefinition extends BaseEntity {
  @Column({ length: 100 })
  @Index()
  tenantId: string;

  /** Уникальное имя tool (snake_case) — именно оно передаётся в LLM */
  @Column({ length: 100 })
  name: string;

  /** Человекочитаемое название */
  @Column({ length: 200 })
  displayName: string;

  /** Описание для LLM (должно быть чётким и точным) */
  @Column({ type: 'text' })
  description: string;

  /** JSON Schema входных параметров (валидируется перед вызовом) */
  @Column({ type: 'json' })
  inputSchema: Record<string, any>;

  /** JSON Schema выходного результата */
  @Column({ type: 'json' })
  outputSchema: Record<string, any>;

  /**
   * Уровень побочных эффектов:
   * - read: только чтение данных
   * - write: изменяет данные внутри системы
   * - external_call: вызывает внешние API
   * - money: финансовые операции (требует явного подтверждения)
   */
  @Column({
    type: 'enum',
    enum: ['read', 'write', 'external_call', 'money'],
    default: 'read',
  })
  sideEffectLevel: string;

  /**
   * Тип исполнителя:
   * - local: вызов зарегистрированного NestJS сервиса
   * - http: HTTP запрос к внешнему API
   * - mcp: MCP-совместимый сервер инструментов
   */
  @Column({
    type: 'enum',
    enum: ['local', 'http', 'mcp'],
    default: 'local',
  })
  executorType: string;

  /**
   * Конфигурация исполнителя:
   * для local: { handlerClass: string }
   * для http: { url: string, method: string, headers: object, authType: string }
   * для mcp: { serverUrl: string, toolName: string }
   */
  @Column({ type: 'json' })
  executorConfig: Record<string, any>;

  /** Таймаут выполнения в мс */
  @Column({ default: 30000 })
  timeoutMs: number;

  /** Политика повторных попыток */
  @Column({ type: 'json', nullable: true })
  retryPolicy: Record<string, any>;

  /** Требует ли явного подтверждения пользователя */
  @Column({ default: false })
  requiresConfirmation: boolean;

  /** Активен ли инструмент */
  @Column({ default: true })
  isActive: boolean;

  /** Категория для группировки (search, write, database, communication, etc.) */
  @Column({ length: 50, nullable: true })
  category: string;

  @Column({ type: 'json', nullable: true })
  metadata: Record<string, any>;
}
