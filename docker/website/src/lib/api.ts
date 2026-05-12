const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api/v1';
const DEFAULT_TENANT = process.env.NEXT_PUBLIC_DEFAULT_TENANT || 'default';

export interface StartChatResult {
  conversationId: string;
  runId: string;
  reply: string;
  status: string;
  usage?: unknown;
}

export interface SendMessageResult {
  reply: string;
  runId: string;
  status: string;
  usage?: unknown;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const url = `${API_BASE.replace(/\/$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    'X-Tenant-Id': DEFAULT_TENANT,
    ...(options.headers as Record<string, string>),
  };

  const response = await fetch(url, { ...options, headers });
  const text = await response.text();
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(`Некорректный ответ API (${response.status})`);
  }

  if (!response.ok) {
    const err = body as { message?: string; error?: string };
    const msg = err?.message || err?.error || `HTTP ${response.status}`;
    throw new Error(msg);
  }

  const wrapped = body as { success?: boolean; data?: T };
  if (wrapped && typeof wrapped === 'object' && 'data' in wrapped && wrapped.success !== false) {
    return wrapped.data as T;
  }
  return body as T;
}

export async function startChat(
  agentSlug: string,
  message: string,
  userId: string,
): Promise<StartChatResult> {
  return request<StartChatResult>('/runtime/start', {
    method: 'POST',
    body: JSON.stringify({ agentSlug, message, userId }),
  });
}

export async function sendChatMessage(
  conversationId: string,
  message: string,
): Promise<SendMessageResult> {
  return request<SendMessageResult>(`/runtime/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ message }),
  });
}
