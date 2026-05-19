import {
  Injectable,
  NotFoundException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AgentDefinition } from './entities/agent-definition.entity';
import { CreateAgentDto, UpdateAgentDto } from './dto/agent.dto';

/**
 * AgentsService — управление агентами.
 *
 * Инкапсулирует всю бизнес-логику работы с AgentDefinition:
 * создание, обновление, версионирование, активация.
 */
@Injectable()
export class AgentsService {
  private readonly logger = new Logger(AgentsService.name);

  constructor(
    @InjectRepository(AgentDefinition)
    private readonly repo: Repository<AgentDefinition>,
  ) {}

  async create(tenantId: string, dto: CreateAgentDto): Promise<AgentDefinition> {
    // Проверяем уникальность slug в рамках тенанта
    const existing = await this.repo.findOne({ where: { tenantId, slug: dto.slug } });
    if (existing) {
      throw new ConflictException(`Агент со slug "${dto.slug}" уже существует`);
    }

    const agent = this.repo.create({ ...dto, tenantId });
    const saved = await this.repo.save(agent);
    this.logger.log(`Создан агент: ${saved.slug} (${saved.id}) для tenant=${tenantId}`);
    return saved;
  }

  async findAll(tenantId: string): Promise<AgentDefinition[]> {
    return this.repo.find({
      where: { tenantId },
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(tenantId: string, id: string): Promise<AgentDefinition> {
    const agent = await this.repo.findOne({ where: { id, tenantId } });
    if (!agent) throw new NotFoundException(`Агент ${id} не найден`);
    return agent;
  }

  async findBySlug(tenantId: string, slug: string): Promise<AgentDefinition> {
    const agent = await this.repo.findOne({ where: { tenantId, slug, isActive: true } });
    if (!agent) throw new NotFoundException(`Агент со slug "${slug}" не найден или неактивен`);
    return agent;
  }

  async update(tenantId: string, id: string, dto: UpdateAgentDto): Promise<AgentDefinition> {
    const agent = await this.findOne(tenantId, id);
    const { modelPolicy, routingPolicy, ...rest } = dto;
    if (modelPolicy) {
      agent.modelPolicy = { ...agent.modelPolicy, ...modelPolicy };
    }
    if (routingPolicy) {
      agent.routingPolicy = { ...agent.routingPolicy, ...routingPolicy };
    }
    Object.assign(agent, rest);
    return this.repo.save(agent);
  }

  async remove(tenantId: string, id: string): Promise<void> {
    const agent = await this.findOne(tenantId, id);
    await this.repo.softDelete(id);
    this.logger.log(`Удалён агент: ${agent.slug} (${id})`);
  }

  async getActiveAgentsForTenant(tenantId: string): Promise<AgentDefinition[]> {
    return this.repo.find({ where: { tenantId, isActive: true } });
  }
}
