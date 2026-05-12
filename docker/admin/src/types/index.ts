export interface AgentIdentity {
  systemPrompt: string;
  communicationStyle?: string;
  language?: string;
  responseFormat?: string;
  persona?: Record<string, unknown>;
}

export interface ModelPolicy {
  preferredModel: string;
  fallbackModels?: string[];
  maxTokens?: number;
  temperature?: number;
  topP?: number;
}

export interface CollaborationPolicy {
  role: 'supervisor' | 'worker' | 'standalone';
  canDelegateTo?: string[];
  maxRevisionCycles?: number;
}

export interface MemoryPolicy {
  shortTermTurns?: number;
  longTermEnabled?: boolean;
  /** Сколько чанков подтягивать из базы знаний за один запрос (RAG), по умолчанию на бэкенде 8 */
  ragTopK?: number;
}

export interface BudgetPolicy {
  maxCostPerRequestUsd?: number;
  dailyBudgetUsd?: number;
  monthlyBudgetUsd?: number;
  degradationPolicy?: 'error' | 'downgrade_model' | 'skip_tools';
}

export interface AgentDefinition {
  id: string;
  tenantId: string;
  slug: string;
  name: string;
  description?: string;
  identity: AgentIdentity;
  modelPolicy: ModelPolicy;
  toolIds?: string[];
  collaborationPolicy?: CollaborationPolicy;
  budgetPolicy?: BudgetPolicy;
  memoryPolicy?: MemoryPolicy;
  knowledgeSourceIds?: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ToolDefinition {
  id: string;
  tenantId: string;
  name: string;
  displayName: string;
  description: string;
  category?: string;
  executorType: 'local' | 'http' | 'mcp';
  executorConfig: Record<string, unknown>;
  inputSchema: Record<string, unknown>;
  outputSchema?: Record<string, unknown>;
  sideEffectLevel?: 'read' | 'write' | 'none';
  timeoutMs?: number;
  retryPolicy?: Record<string, unknown>;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Conversation {
  id: string;
  tenantId: string;
  agentId?: string;
  userId?: string;
  status: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface Message {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  isInternal: boolean;
  toolCallId?: string;
  toolName?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface RunStep {
  id: string;
  runId: string;
  type: string;
  status: string;
  inputTokens?: number;
  outputTokens?: number;
  costUsd?: number;
  durationMs?: number;
  createdAt: string;
}

export interface AgentRun {
  id: string;
  conversationId: string;
  agentId: string;
  status: string;
  inputTokens?: number;
  outputTokens?: number;
  costUsd?: number;
  startedAt: string;
  completedAt?: string;
  steps?: RunStep[];
}

export interface BudgetAccount {
  id: string;
  scopeType: string;
  scopeId: string;
  period: 'daily' | 'monthly' | 'total';
  limitUsd: number;
  spentUsd: number;
  reservedUsd: number;
  limitMode: 'hard_limit' | 'soft_limit';
  periodStart: string;
  periodEnd: string;
  isActive: boolean;
}

export interface BudgetUsage {
  daily: BudgetAccount | null;
  monthly: BudgetAccount | null;
}

export interface KnowledgeSource {
  id: string;
  tenantId: string;
  name: string;
  description?: string;
  sourceType: 'text' | 'url' | 'file';
  sourceConfig: Record<string, unknown>;
  indexingConfig?: {
    chunkSize?: number;
    chunkOverlap?: number;
  };
  indexingStatus: 'pending' | 'indexing' | 'indexed' | 'failed' | 'outdated';
  chunkCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeChunk {
  id: string;
  sourceId: string;
  chunkIndex: number;
  content: string;
  tokenCount?: number;
  createdAt: string;
}

export interface StartRunResponse {
  conversationId: string;
  runId: string;
  reply?: string;
  response?: string;
}

export interface SendMessageResponse {
  runId: string;
  reply?: string;
  response?: string;
}

export interface HealthStatus {
  status: string;
  info?: Record<string, unknown>;
}
