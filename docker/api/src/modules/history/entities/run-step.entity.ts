import { Entity, Column, Index, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { AgentRun } from './agent-run.entity';

/**
 * RunStep — один шаг в выполнении агента.
 * Позволяет воспроизвести весь путь принятия решений:
 * retrieval → policy → llm → tool → delegation → etc.
 */
@Entity('run_steps')
@Index(['runId', 'stepIndex'])
export class RunStep extends BaseEntity {
  @Column()
  @Index()
  runId: string;

  @ManyToOne(() => AgentRun, (run) => run.steps)
  @JoinColumn({ name: 'runId' })
  run: AgentRun;

  /** Порядковый номер шага в рамках run */
  @Column({ type: 'int', default: 0 })
  stepIndex: number;

  /**
   * Тип шага:
   * - retrieval: поиск в базе знаний
   * - policy_decision: решение policy engine
   * - llm_call: вызов языковой модели
   * - tool_call: вызов инструмента
   * - delegation: делегирование воркеру
   * - memory_read/write: работа с памятью
   * - output: финальный ответ
   */
  @Column({
    type: 'enum',
    enum: [
      'retrieval',
      'policy_decision',
      'llm_call',
      'tool_call',
      'delegation',
      'memory_read',
      'memory_write',
      'output',
    ],
  })
  stepType: string;

  /** Входные данные шага */
  @Column({ type: 'json', nullable: true })
  input: Record<string, any>;

  /** Выходные данные шага */
  @Column({ type: 'json', nullable: true })
  output: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ['pending', 'running', 'completed', 'failed', 'skipped'],
    default: 'pending',
  })
  status: string;

  /** Время выполнения шага в мс */
  @Column({ type: 'int', nullable: true })
  durationMs: number;

  /** Использованные токены (для llm_call) */
  @Column({ type: 'int', nullable: true })
  tokensInput: number;

  @Column({ type: 'int', nullable: true })
  tokensOutput: number;

  /** Стоимость шага в USD */
  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  costUsd: number;

  /** Сообщение об ошибке */
  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  /** OTel Span ID */
  @Column({ length: 32, nullable: true })
  spanId: string;

  @Column({ type: 'json', nullable: true })
  metadata: Record<string, any>;
}
