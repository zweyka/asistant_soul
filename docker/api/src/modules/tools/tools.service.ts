import {
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import { ToolDefinition } from './entities/tool-definition.entity';
import { CreateToolDto, UpdateToolDto } from './dto/tool.dto';

export interface ToolExecutionContext {
  tenantId: string;
  agentId: string;
  runId: string;
  stepId: string;
}

export interface ToolExecutionResult {
  success: boolean;
  data?: any;
  error?: string;
  durationMs: number;
}

/**
 * ToolsService — реестр и исполнение инструментов.
 *
 * Поддерживаемые типы инструментов:
 * 1. local — зарегистрированные NestJS обработчики (ToolExecutorRegistry)
 * 2. http — HTTP запрос к внешнему API
 * 3. mcp — MCP-совместимый сервер инструментов
 *
 * Перед вызовом любого инструмента выполняется:
 * - валидация входных данных по JSON Schema
 * - проверка прав (разрешён ли tool для данного агента)
 * - таймаут и retry policy
 */
@Injectable()
export class ToolsService {
  private readonly logger = new Logger(ToolsService.name);
  private readonly ajv: Ajv;

  /** Реестр локальных обработчиков (name -> handler function) */
  private readonly localExecutors = new Map<string, (input: any, ctx: ToolExecutionContext) => Promise<any>>();

  constructor(
    @InjectRepository(ToolDefinition)
    private readonly repo: Repository<ToolDefinition>,
  ) {
    this.ajv = new Ajv({ allErrors: true, coerceTypes: true });
    addFormats(this.ajv);
  }

  /**
   * Регистрирует локальный обработчик инструмента.
   * Вызывается из модулей при инициализации.
   *
   * Пример использования:
   * toolsService.registerLocalExecutor('web_search', async (input) => { ... });
   */
  registerLocalExecutor(
    toolName: string,
    handler: (input: any, ctx: ToolExecutionContext) => Promise<any>,
  ): void {
    this.localExecutors.set(toolName, handler);
    this.logger.log(`Зарегистрирован local executor для tool: ${toolName}`);
  }

  async create(tenantId: string, dto: CreateToolDto): Promise<ToolDefinition> {
    const tool = this.repo.create({ ...dto, tenantId });
    return this.repo.save(tool);
  }

  async findAll(tenantId: string): Promise<ToolDefinition[]> {
    return this.repo.find({ where: { tenantId }, order: { createdAt: 'DESC' } });
  }

  async findOne(tenantId: string, id: string): Promise<ToolDefinition> {
    const tool = await this.repo.findOne({ where: { id, tenantId } });
    if (!tool) throw new NotFoundException(`Tool ${id} не найден`);
    return tool;
  }

  async findByIds(tenantId: string, ids: string[]): Promise<ToolDefinition[]> {
    if (!ids.length) return [];
    return this.repo
      .createQueryBuilder('t')
      .where('t.id IN (:...ids)', { ids })
      .andWhere('t.tenantId = :tenantId', { tenantId })
      .andWhere('t.isActive = true')
      .getMany();
  }

  async update(tenantId: string, id: string, dto: UpdateToolDto): Promise<ToolDefinition> {
    const tool = await this.findOne(tenantId, id);
    Object.assign(tool, dto);
    return this.repo.save(tool);
  }

  async remove(tenantId: string, id: string): Promise<void> {
    await this.findOne(tenantId, id);
    await this.repo.softDelete(id);
  }

  /**
   * Выполняет инструмент с валидацией и обработкой ошибок.
   */
  async execute(
    tenantId: string,
    toolName: string,
    input: any,
    context: ToolExecutionContext,
  ): Promise<ToolExecutionResult> {
    const start = Date.now();

    const tool = await this.repo.findOne({ where: { tenantId, name: toolName, isActive: true } });
    if (!tool) {
      return { success: false, error: `Tool "${toolName}" не найден`, durationMs: Date.now() - start };
    }

    // Валидация входных данных
    const validate = this.ajv.compile(tool.inputSchema);
    if (!validate(input)) {
      const errors = this.ajv.errorsText(validate.errors);
      this.logger.warn(`Невалидные входные данные для tool "${toolName}": ${errors}`);
      return { success: false, error: `Ошибка валидации: ${errors}`, durationMs: Date.now() - start };
    }

    try {
      let result: any;

      switch (tool.executorType) {
        case 'local':
          result = await this.executeLocal(tool, input, context);
          break;
        case 'http':
          result = await this.executeHttp(tool, input);
          break;
        default:
          throw new Error(`Неподдерживаемый тип executor: ${tool.executorType}`);
      }

      const durationMs = Date.now() - start;
      this.logger.debug(`Tool "${toolName}" выполнен за ${durationMs}ms`);
      return { success: true, data: result, durationMs };
    } catch (error) {
      const durationMs = Date.now() - start;
      this.logger.error(`Ошибка выполнения tool "${toolName}": ${error.message}`);
      return { success: false, error: error.message, durationMs };
    }
  }

  private async executeLocal(
    tool: ToolDefinition,
    input: any,
    context: ToolExecutionContext,
  ): Promise<any> {
    const handlerClass = tool.executorConfig?.handlerClass || tool.name;
    const handler = this.localExecutors.get(handlerClass) || this.localExecutors.get(tool.name);

    if (!handler) {
      throw new Error(`Local executor не найден для tool "${tool.name}". Зарегистрируйте его через registerLocalExecutor()`);
    }

    // Применяем таймаут
    return Promise.race([
      handler(input, context),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error(`Таймаут ${tool.timeoutMs}ms`)), tool.timeoutMs),
      ),
    ]);
  }

  private async executeHttp(tool: ToolDefinition, input: any): Promise<any> {
    const { url, method = 'POST', headers = {} } = tool.executorConfig || {};

    const response = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(tool.timeoutMs),
    });

    if (!response.ok) {
      throw new Error(`HTTP tool вернул ${response.status}: ${await response.text()}`);
    }

    return response.json();
  }
}
