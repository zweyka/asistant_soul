import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

/**
 * AgentDefinition — версионируемый "пакет агента".
 *
 * Каждый агент имеет:
 * - identity: персонаж, имя, стиль общения
 * - modelPolicy: предпочтения LLM + fallback
 * - toolIds: список разрешённых инструментов
 * - knowledgeSourceIds: источники знаний (RAG)
 * - routingPolicy: правила выбора инструмента/действия
 * - memoryPolicy: что и как долго помнить
 * - collaborationPolicy: кому можно делегировать задачи
 */
@Entity('agent_definitions')
@Index(['tenantId', 'slug'])
export class AgentDefinition extends BaseEntity {
  @Column({ length: 100 })
  @Index()
  tenantId: string;

  /** Человекочитаемый уникальный идентификатор (например: "manager-agent") */
  @Column({ length: 100 })
  slug: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  /** Версия конфига агента (semver) */
  @Column({ length: 20, default: '1.0.0' })
  version: string;

  /** Активен ли агент */
  @Column({ default: true })
  isActive: boolean;

  /**
   * Идентичность агента: имя персонажа, стиль, тон, язык
   * {
   *   persona: string,
   *   communicationStyle: 'formal' | 'friendly' | 'technical' | 'creative',
   *   language: string,
   *   responseFormat: 'prose' | 'markdown' | 'json',
   *   systemPrompt: string,
   *   promptFragments: string[]
   * }
   */
  @Column({ type: 'json' })
  identity: Record<string, any>;

  /**
   * Политика выбора LLM модели:
   * {
   *   preferredModel: string,
   *   fallbackModels: string[],
   *   maxTokens: number,
   *   temperature: number,
   *   taskModelMap: { [taskType]: string }
   * }
   */
  @Column({ type: 'json' })
  modelPolicy: Record<string, any>;

  /** UUID инструментов, доступных агенту */
  @Column({ type: 'json', default: '[]' })
  toolIds: string[];

  /** UUID источников знаний для RAG */
  @Column({ type: 'json', default: '[]' })
  knowledgeSourceIds: string[];

  /**
   * Политика маршрутизации (правила выбора инструмента):
   * { rules: RoutingRule[] }
   */
  @Column({ type: 'json', nullable: true })
  routingPolicy: Record<string, any>;

  /**
   * Политика памяти:
   * {
   *   shortTermTurns: number,    — сколько сообщений держать в контексте
   *   longTermEnabled: boolean,  — включить долгосрочную память
   *   longTermTtlDays: number
   * }
   */
  @Column({ type: 'json', nullable: true })
  memoryPolicy: Record<string, any>;

  /**
   * Политика многоагентного взаимодействия:
   * {
   *   role: 'supervisor' | 'worker' | 'standalone',
   *   canDelegateTo: string[],   — slug-и агентов-воркеров
   *   maxDelegationDepth: number,
   *   maxRevisionCycles: number
   * }
   */
  @Column({ type: 'json', nullable: true })
  collaborationPolicy: Record<string, any>;

  /**
   * Политика безопасности:
   * {
   *   piiRedaction: boolean,
   *   allowedDomains: string[],
   *   requireConfirmation: string[]  — типы действий с подтверждением
   * }
   */
  @Column({ type: 'json', nullable: true })
  safetyPolicy: Record<string, any>;

  /** Метаданные: создатель, теги, иконка */
  @Column({ type: 'json', nullable: true })
  metadata: Record<string, any>;
}
