import type {
  AgentDefinition,
  ToolDefinition,
  Conversation,
  Message,
  AgentRun,
  BudgetUsage,
  KnowledgeSource,
  KnowledgeChunk,
  StartRunResponse,
  SendMessageResponse,
  HealthStatus,
} from '@/types';

export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api/v1';

export const DEFAULT_TENANT =
  process.env.NEXT_PUBLIC_DEFAULT_TENANT || 'default';

function buildHeaders(tenantId: string): HeadersInit {
  return {
    'Content-Type': 'application/json',
    'X-Tenant-Id': tenantId,
  };
}

interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  traceId?: string;
  timestamp?: string;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  tenantId: string = DEFAULT_TENANT,
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { ...buildHeaders(tenantId), ...(options.headers ?? {}) },
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { message?: string; data?: { message?: string } };
    throw new Error(
      body?.message ?? body?.data?.message ?? `HTTP ${res.status}: ${res.statusText}`,
    );
  }

  if (res.status === 204) return undefined as T;

  const json = await res.json();

  // Unwrap ResponseInterceptor envelope: { success, data, traceId, timestamp }
  if (
    json !== null &&
    typeof json === 'object' &&
    'success' in json &&
    'data' in json
  ) {
    return (json as ApiEnvelope<T>).data;
  }

  return json as T;
}

// ─── Agents ─────────────────────────────────────────────────────────────────

export const agentsApi = {
  list: (tenantId?: string) =>
    request<AgentDefinition[]>('/agents', {}, tenantId),

  get: (id: string, tenantId?: string) =>
    request<AgentDefinition>(`/agents/${id}`, {}, tenantId),

  create: (data: Partial<AgentDefinition>, tenantId?: string) =>
    request<AgentDefinition>(
      '/agents',
      { method: 'POST', body: JSON.stringify(data) },
      tenantId,
    ),

  update: (id: string, data: Partial<AgentDefinition>, tenantId?: string) =>
    request<AgentDefinition>(
      `/agents/${id}`,
      { method: 'PUT', body: JSON.stringify(data) },
      tenantId,
    ),

  delete: (id: string, tenantId?: string) =>
    request<void>(`/agents/${id}`, { method: 'DELETE' }, tenantId),
};

// ─── Tools ──────────────────────────────────────────────────────────────────

export const toolsApi = {
  list: (tenantId?: string) =>
    request<ToolDefinition[]>('/tools', {}, tenantId),

  get: (id: string, tenantId?: string) =>
    request<ToolDefinition>(`/tools/${id}`, {}, tenantId),

  create: (data: Partial<ToolDefinition>, tenantId?: string) =>
    request<ToolDefinition>(
      '/tools',
      { method: 'POST', body: JSON.stringify(data) },
      tenantId,
    ),

  update: (id: string, data: Partial<ToolDefinition>, tenantId?: string) =>
    request<ToolDefinition>(
      `/tools/${id}`,
      { method: 'PUT', body: JSON.stringify(data) },
      tenantId,
    ),

  delete: (id: string, tenantId?: string) =>
    request<void>(`/tools/${id}`, { method: 'DELETE' }, tenantId),
};

// ─── Conversations ───────────────────────────────────────────────────────────

export const conversationsApi = {
  list: (tenantId?: string) =>
    request<Conversation[]>('/conversations', {}, tenantId),

  get: (id: string, tenantId?: string) =>
    request<Conversation>(`/conversations/${id}`, {}, tenantId),

  getMessages: (id: string, includeInternal = false, tenantId?: string) =>
    request<Message[]>(
      `/conversations/${id}/messages?includeInternal=${includeInternal}`,
      {},
      tenantId,
    ),

  getRuns: (id: string, tenantId?: string) =>
    request<AgentRun[]>(`/conversations/${id}/runs`, {}, tenantId),
};

// ─── Runtime ────────────────────────────────────────────────────────────────

export const runtimeApi = {
  start: (
    agentSlug: string,
    message: string,
    userId: string,
    tenantId?: string,
  ) =>
    request<StartRunResponse>(
      '/runtime/start',
      { method: 'POST', body: JSON.stringify({ agentSlug, message, userId }) },
      tenantId,
    ),

  send: (conversationId: string, message: string, tenantId?: string) =>
    request<SendMessageResponse>(
      `/runtime/conversations/${conversationId}/messages`,
      { method: 'POST', body: JSON.stringify({ message }) },
      tenantId,
    ),
};

// ─── Budget ─────────────────────────────────────────────────────────────────

export const budgetApi = {
  getUsage: (tenantId?: string) =>
    request<BudgetUsage>('/budget/usage', {}, tenantId),

  getAgentUsage: (agentId: string, tenantId?: string) =>
    request<BudgetUsage>(`/budget/agents/${agentId}/usage`, {}, tenantId),
};

// ─── Knowledge ──────────────────────────────────────────────────────────────

export const knowledgeApi = {
  listSources: (tenantId?: string) =>
    request<KnowledgeSource[]>('/knowledge/sources', {}, tenantId),

  getSource: (sourceId: string, tenantId?: string) =>
    request<KnowledgeSource>(`/knowledge/sources/${sourceId}`, {}, tenantId),

  createSource: (data: Partial<KnowledgeSource>, tenantId?: string) =>
    request<KnowledgeSource>(
      '/knowledge/sources',
      { method: 'POST', body: JSON.stringify(data) },
      tenantId,
    ),

  updateSource: (sourceId: string, data: Partial<KnowledgeSource>, tenantId?: string) =>
    request<KnowledgeSource>(
      `/knowledge/sources/${sourceId}`,
      { method: 'PUT', body: JSON.stringify(data) },
      tenantId,
    ),

  deleteSource: (sourceId: string, tenantId?: string) =>
    request<void>(`/knowledge/sources/${sourceId}`, { method: 'DELETE' }, tenantId),

  indexText: (sourceId: string, text: string, tenantId?: string) =>
    request<{ chunksCreated: number }>(
      `/knowledge/sources/${sourceId}/index`,
      { method: 'POST', body: JSON.stringify({ text }) },
      tenantId,
    ),

  getSourceChunks: (sourceId: string, limit = 50, offset = 0, tenantId?: string) =>
    request<KnowledgeChunk[]>(
      `/knowledge/sources/${sourceId}/chunks?limit=${limit}&offset=${offset}`,
      {},
      tenantId,
    ),

  getSourceContent: (sourceId: string, tenantId?: string) =>
    request<{ sourceId: string; content: string }>(
      `/knowledge/sources/${sourceId}/content`,
      {},
      tenantId,
    ),
};

// ─── Health ─────────────────────────────────────────────────────────────────

export const healthApi = {
  check: () => request<HealthStatus>('/health', {}, DEFAULT_TENANT),
};
