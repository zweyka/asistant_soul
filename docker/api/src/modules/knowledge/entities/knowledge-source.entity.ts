import { Entity, Column, Index, OneToMany } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { KnowledgeChunk } from './knowledge-chunk.entity';

/**
 * KnowledgeSource — источник знаний для RAG.
 *
 * Поддерживаемые типы:
 * - file: загруженный файл (PDF, TXT, DOCX, MD)
 * - url: веб-страница
 * - text: прямой текст
 * - database: SQL запрос к таблице
 */
@Entity('knowledge_sources')
@Index(['tenantId', 'name'])
export class KnowledgeSource extends BaseEntity {
  @Column({ length: 100 })
  @Index()
  tenantId: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ['file', 'url', 'text', 'database'] })
  sourceType: string;

  /**
   * Конфигурация источника:
   * для file: { filePath: string, mimeType: string }
   * для url: { url: string, crawlDepth: number }
   * для text: { content: string }
   */
  @Column({ type: 'json' })
  sourceConfig: Record<string, any>;

  /**
   * Настройки индексации:
   * {
   *   chunkSize: number,
   *   chunkOverlap: number,
   *   embeddingModel: string
   * }
   */
  @Column({ type: 'json', nullable: true })
  indexingConfig: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ['pending', 'indexing', 'indexed', 'failed', 'outdated'],
    default: 'pending',
  })
  indexingStatus: string;

  @Column({ type: 'datetime', nullable: true })
  lastIndexedAt: Date;

  @Column({ type: 'int', default: 0 })
  chunkCount: number;

  @Column({ default: true })
  isActive: boolean;

  @Column({ type: 'json', nullable: true })
  metadata: Record<string, any>;

  @OneToMany(() => KnowledgeChunk, (chunk) => chunk.source)
  chunks: KnowledgeChunk[];
}
