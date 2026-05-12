import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { KnowledgeSource } from './entities/knowledge-source.entity';
import { KnowledgeChunk } from './entities/knowledge-chunk.entity';

export interface RetrievalResult {
  chunkId: string;
  sourceId: string;
  sourceName: string;
  content: string;
  relevanceScore: number;
  positionMetadata?: Record<string, any>;
}

/**
 * KnowledgeService — управление базой знаний и RAG.
 *
 * Текущая реализация:
 * - Хранение embedding векторов в MySQL как JSON
 * - Косинусное сходство в памяти (для небольших баз)
 * - Для production рекомендуем вынести в Qdrant/Pinecone
 *
 * Pipeline индексации:
 * 1. Загрузка документа
 * 2. Чанкинг (по параграфам или фиксированному размеру)
 * 3. Генерация embedding через OpenAI text-embedding-3-small
 * 4. Сохранение в MySQL
 *
 * Pipeline retrieval:
 * 1. Embedding запроса пользователя
 * 2. Косинусное сходство со всеми чанками источника
 * 3. Top-K релевантных чанков
 */
@Injectable()
export class KnowledgeService {
  private readonly logger = new Logger(KnowledgeService.name);
  private readonly embeddingClient: OpenAI;

  constructor(
    @InjectRepository(KnowledgeSource)
    private readonly sourceRepo: Repository<KnowledgeSource>,
    @InjectRepository(KnowledgeChunk)
    private readonly chunkRepo: Repository<KnowledgeChunk>,
    private readonly configService: ConfigService,
  ) {
    this.embeddingClient = new OpenAI({
      apiKey: this.configService.get<string>('app.llm.openaiApiKey'),
    });
  }

  async createSource(tenantId: string, data: {
    name: string;
    description?: string;
    sourceType: 'text' | 'file' | 'url';
    sourceConfig: Record<string, any>;
    indexingConfig?: Record<string, any>;
  }): Promise<KnowledgeSource> {
    const source = this.sourceRepo.create({ ...data, tenantId });
    return this.sourceRepo.save(source);
  }

  async updateSource(
    tenantId: string,
    sourceId: string,
    data: {
      name?: string;
      description?: string;
      indexingConfig?: Record<string, any>;
    },
  ): Promise<KnowledgeSource | null> {
    const source = await this.getSource(tenantId, sourceId);
    if (!source) return null;

    source.name = data.name ?? source.name;
    source.description = data.description ?? source.description;
    source.indexingConfig = data.indexingConfig
      ? { ...(source.indexingConfig || {}), ...data.indexingConfig }
      : source.indexingConfig;

    return this.sourceRepo.save(source);
  }

  async removeSource(tenantId: string, sourceId: string): Promise<boolean> {
    const result = await this.sourceRepo.softDelete({ id: sourceId, tenantId });
    return (result.affected || 0) > 0;
  }

  async listSources(tenantId: string): Promise<KnowledgeSource[]> {
    return this.sourceRepo.find({
      where: { tenantId },
      order: { createdAt: 'DESC' },
    });
  }

  async getSource(tenantId: string, sourceId: string): Promise<KnowledgeSource | null> {
    return this.sourceRepo.findOne({ where: { id: sourceId, tenantId } });
  }

  async listSourceChunks(
    tenantId: string,
    sourceId: string,
    limit = 50,
    offset = 0,
  ): Promise<KnowledgeChunk[]> {
    const source = await this.getSource(tenantId, sourceId);
    if (!source) return [];

    return this.chunkRepo.find({
      where: { sourceId },
      order: { chunkIndex: 'ASC' },
      take: limit,
      skip: offset,
    });
  }

  async getSourceContent(tenantId: string, sourceId: string): Promise<string | null> {
    const source = await this.getSource(tenantId, sourceId);
    if (!source) return null;

    const chunks = await this.chunkRepo.find({
      where: { sourceId },
      order: { chunkIndex: 'ASC' },
      select: ['content'],
    });

    return chunks.map((c) => c.content).join('\n\n');
  }

  async indexText(sourceId: string, text: string): Promise<void> {
    const source = await this.sourceRepo.findOneOrFail({ where: { id: sourceId } });
    await this.sourceRepo.update(sourceId, { indexingStatus: 'indexing' });

    try {
      const chunkSize = source.indexingConfig?.chunkSize || 500;
      const chunkOverlap = source.indexingConfig?.chunkOverlap || 50;
      const chunks = this.splitIntoChunks(text, chunkSize, chunkOverlap);

      // Удаляем старые чанки
      await this.chunkRepo.delete({ sourceId });

      for (let i = 0; i < chunks.length; i++) {
        const embedding = await this.generateEmbedding(chunks[i]);
        await this.chunkRepo.save(
          this.chunkRepo.create({
            sourceId,
            chunkIndex: i,
            content: chunks[i],
            embedding,
            tokenCount: Math.ceil(chunks[i].length / 4),
          }),
        );
      }

      await this.sourceRepo.update(sourceId, {
        indexingStatus: 'indexed',
        lastIndexedAt: new Date(),
        chunkCount: chunks.length,
      });

      this.logger.log(`Проиндексирован источник ${source.name}: ${chunks.length} чанков`);
    } catch (error) {
      await this.sourceRepo.update(sourceId, { indexingStatus: 'failed' });
      this.logger.error(`Ошибка индексации источника ${sourceId}: ${error.message}`);
      throw error;
    }
  }

  /**
   * Поиск релевантных чанков для запроса пользователя.
   */
  async retrieve(
    tenantId: string,
    sourceIds: string[],
    query: string,
    topK = 5,
  ): Promise<RetrievalResult[]> {
    if (!sourceIds.length) return [];

    const queryEmbedding = await this.generateEmbedding(query);

    const chunks = await this.chunkRepo
      .createQueryBuilder('c')
      .innerJoin('knowledge_sources', 's', 's.id = c.sourceId')
      .where('c.sourceId IN (:...ids)', { ids: sourceIds })
      .andWhere('s.tenantId = :tenantId', { tenantId })
      .andWhere('s.deletedAt IS NULL')
      .getMany();

    if (!chunks.length) return [];

    // Вычисляем косинусное сходство и сортируем
    const scored = chunks
      .filter((c) => c.embedding && c.embedding.length > 0)
      .map((chunk) => ({
        chunk,
        score: this.cosineSimilarity(queryEmbedding, chunk.embedding),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);

    // Загружаем источники для имён
    const sourceMap = new Map<string, KnowledgeSource>();
    for (const { chunk } of scored) {
      if (!sourceMap.has(chunk.sourceId)) {
        const source = await this.sourceRepo.findOne({ where: { id: chunk.sourceId } });
        if (source) sourceMap.set(chunk.sourceId, source);
      }
    }

    return scored.map(({ chunk, score }) => ({
      chunkId: chunk.id,
      sourceId: chunk.sourceId,
      sourceName: sourceMap.get(chunk.sourceId)?.name || chunk.sourceId,
      content: chunk.content,
      relevanceScore: score,
      positionMetadata: chunk.positionMetadata,
    }));
  }

  private async generateEmbedding(text: string): Promise<number[]> {
    const response = await this.embeddingClient.embeddings.create({
      model: 'text-embedding-3-small',
      input: text.slice(0, 8000),
    });
    return response.data[0].embedding;
  }

  private splitIntoChunks(text: string, chunkSize: number, overlap: number): string[] {
    const chunks: string[] = [];
    const words = text.split(/\s+/);
    let start = 0;

    while (start < words.length) {
      const end = Math.min(start + chunkSize, words.length);
      chunks.push(words.slice(start, end).join(' '));
      start = end - overlap;
      if (start >= words.length - overlap) break;
    }

    return chunks.filter((c) => c.trim().length > 0);
  }

  private cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) return 0;
    const dot = a.reduce((sum, ai, i) => sum + ai * b[i], 0);
    const magA = Math.sqrt(a.reduce((sum, ai) => sum + ai * ai, 0));
    const magB = Math.sqrt(b.reduce((sum, bi) => sum + bi * bi, 0));
    return magA && magB ? dot / (magA * magB) : 0;
  }
}
