export const WEB_CHAT_STORAGE_KEY = 'vendai_web_chat_v1';

export type StoredChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  error?: boolean;
};

export type PersistedWebChat = {
  version: 1;
  agentSlug: string;
  conversationId: string | null;
  messages: StoredChatMessage[];
};

export function loadWebChat(agentSlug: string): PersistedWebChat | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(WEB_CHAT_STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as PersistedWebChat;
    if (data?.version !== 1 || !Array.isArray(data.messages)) return null;
    if (data.agentSlug !== agentSlug) {
      clearWebChat();
      return null;
    }
    return {
      ...data,
      messages: data.messages.map((m) => ({
        ...m,
        role: m.role === 'assistant' || m.role === 'user' ? m.role : 'user',
      })),
    };
  } catch {
    return null;
  }
}

export function saveWebChat(data: PersistedWebChat): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(WEB_CHAT_STORAGE_KEY, JSON.stringify(data));
  } catch {
    /* quota / private mode */
  }
}

export function clearWebChat(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(WEB_CHAT_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
