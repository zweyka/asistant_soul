import { Entity, Column, Index, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { KnowledgeSource } from './knowledge-source.entity';

/**
 * KnowledgeChunk — чанк (фрагмент) документа с вектором для RAG.
 *
 * NOTE: Полноценный векторный поиск требует расширения pgvector (PostgreSQL)
 * или отдельного векторного хранилища (Pinecone, Qdrant, Weaviate).
 * В текущей реализации для MySQL используем full-text search + BM25,
 * а embedding вектор сохраняем как JSON для простоты и возможности
 * будущей миграции на векторную БД.
 */
@Entity('knowledge_chunks')
@Index(['sourceId', 'chunkIndex'])
export class KnowledgeChunk extends BaseEntity {
  @Column()
  @Index()
  sourceId: string;

  @ManyToOne(() => KnowledgeSource, (src) => src.chunks, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sourceId' })
  source: KnowledgeSource;

  /** Порядковый номер чанка в документе */
  @Column({ type: 'int' })
  chunkIndex: number;

  /** Текстовое содержимое чанка */
  @Column({ type: 'longtext' })
  content: string;

  /** Embedding вектор (хранится как JSON массив float) */
  @Column({ type: 'json', nullable: true })
  embedding: number[];

  /** Метаданные позиции: страница, раздел, заголовок */
  @Column({ type: 'json', nullable: true })
  positionMetadata: Record<string, any>;

  /** Токен-счётчик чанка */
  @Column({ type: 'int', nullable: true })
  tokenCount: number;
}
