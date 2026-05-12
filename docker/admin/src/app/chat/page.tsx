'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { Text, Button, TextInput, TextArea, Select, Loader, Alert, Label } from '@gravity-ui/uikit';
import { agentsApi, runtimeApi, conversationsApi, DEFAULT_TENANT } from '@/lib/api';
import type { AgentDefinition, Message } from '@/types';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  ts: string;
}

interface ActiveConversation {
  id: string;
  agentSlug: string;
}

export default function ChatPage() {
  const [agents, setAgents] = useState<AgentDefinition[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<string>('');
  const [userId, setUserId] = useState('admin_user');
  const [messageText, setMessageText] = useState('');
  const [loading, setLoading] = useState(false);
  const [agentsLoading, setAgentsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeConv, setActiveConv] = useState<ActiveConversation | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  const loadAgents = useCallback(async () => {
    setAgentsLoading(true);
    try {
      const list = await agentsApi.list();
      setAgents(list);
      if (list.length > 0) setSelectedAgent(list[0].slug);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка загрузки агентов');
    } finally {
      setAgentsLoading(false);
    }
  }, []);

  useEffect(() => { loadAgents(); }, [loadAgents]);

  const startNewConversation = () => {
    setActiveConv(null);
    setChatMessages([]);
    setError(null);
  };

  const sendMessage = async () => {
    const text = messageText.trim();
    if (!text || !selectedAgent || loading) return;

    setMessageText('');
    setError(null);

    const userMsg: ChatMessage = { role: 'user', content: text, ts: new Date().toISOString() };
    setChatMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    try {
      let response: string;

      if (!activeConv) {
        const result = await runtimeApi.start(selectedAgent, text, userId);
        setActiveConv({ id: result.conversationId, agentSlug: selectedAgent });
        response = result.reply ?? result.response ?? '';
      } else {
        const result = await runtimeApi.send(activeConv.id, text);
        response = result.reply ?? result.response ?? '';
      }

      const assistantMsg: ChatMessage = {
        role: 'assistant',
        content: response,
        ts: new Date().toISOString(),
      };
      setChatMessages((prev) => [...prev, assistantMsg]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка отправки');
      setChatMessages((prev) => prev.slice(0, -1));
      setMessageText(text);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      sendMessage();
    }
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-title-block">
          <Text variant="display-1">✉️ Чат</Text>
          <Text color="secondary" variant="body-2">Диалог с агентами в реальном времени</Text>
        </div>
      </div>

      <div className="chat-layout">
        {/* Left sidebar: settings */}
        <div className="chat-sidebar">
          {/* Agent selector */}
          <div className="card">
            <Text variant="subheader-2" style={{ marginBottom: 12 }}>Настройки</Text>

            <div className="form-field" style={{ marginBottom: 12 }}>
              <label>Агент</label>
              {agentsLoading ? (
                <Loader size="s" />
              ) : agents.length === 0 ? (
                <Alert theme="warning" message="Нет доступных агентов. Создайте агента сначала." />
              ) : (
                <Select
                  value={[selectedAgent]}
                  onUpdate={(v) => setSelectedAgent(v[0])}
                  options={agents.map((a) => ({ value: a.slug, content: `${a.name} (${a.slug})` }))}
                  width="max"
                  disabled={!!activeConv}
                />
              )}
            </div>

            <div className="form-field" style={{ marginBottom: 16 }}>
              <label>User ID</label>
              <TextInput
                value={userId}
                onUpdate={setUserId}
                placeholder="user_123"
                disabled={!!activeConv}
              />
            </div>

            <Button
              view="outlined"
              width="max"
              onClick={startNewConversation}
              disabled={loading}
            >
              + Новый диалог
            </Button>
          </div>

          {/* Active conversation info */}
          {activeConv && (
            <div className="card">
              <Text variant="caption-2" color="secondary" style={{ display: 'block', marginBottom: 8 }}>
                АКТИВНЫЙ ДИАЛОГ
              </Text>
              <Text variant="caption-2" className="mono">{activeConv.id?.slice(0, 16) ?? '—'}…</Text>
              <br />
              <span style={{ display: 'inline-block', marginTop: 6 }}>
                <Label theme="info" size="xs">
                  {activeConv.agentSlug}
                </Label>
              </span>
              <br />
              <Button
                view="flat"
                size="s"
                style={{ marginTop: 8 }}
                href={`/conversations/${activeConv.id}`}
              >
                Открыть историю →
              </Button>
            </div>
          )}

          {/* Hint */}
          <div style={{ padding: '8px 0' }}>
            <Text variant="caption-2" color="hint">
              Ctrl+Enter или Cmd+Enter для отправки
            </Text>
          </div>
        </div>

        {/* Chat main area */}
        <div className="chat-main">
          {/* Messages */}
          <div className="chat-messages">
            {chatMessages.length === 0 ? (
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 48 }}>✉️</div>
                  <Text color="secondary" variant="body-2" style={{ display: 'block', marginTop: 12 }}>
                    {agents.length === 0
                      ? 'Создайте агентов для начала работы'
                      : 'Выберите агента и начните диалог'}
                  </Text>
                </div>
              </div>
            ) : (
              chatMessages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`message-bubble message-bubble--${msg.role}`}
                >
                  <div className="message-avatar">
                    {msg.role === 'user' ? '👤' : '🤖'}
                  </div>
                  <div>
                    <div className="message-body">
                      <Text style={{ whiteSpace: 'pre-wrap' }}>{msg.content}</Text>
                    </div>
                    <div className="message-meta">
                      <Text variant="caption-1" color="hint">
                        {new Date(msg.ts).toLocaleTimeString('ru')}
                      </Text>
                    </div>
                  </div>
                </div>
              ))
            )}
            {loading && (
              <div className="message-bubble message-bubble--assistant">
                <div className="message-avatar">🤖</div>
                <div className="message-body">
                  <Loader size="s" />
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Error */}
          {error && (
            <div style={{ padding: '8px 16px' }}>
              <Alert theme="danger" message={error} />
            </div>
          )}

          {/* Input area */}
          <div className="chat-input-area">
            <div style={{ flex: 1 }}>
              <TextArea
                value={messageText}
                onUpdate={setMessageText}
                rows={3}
                placeholder={
                  agents.length === 0
                    ? 'Сначала создайте агента…'
                    : `Сообщение для ${selectedAgent || 'агента'}… (Ctrl+Enter для отправки)`
                }
                disabled={loading || agents.length === 0}
                onKeyDown={handleKeyDown}
              />
            </div>
            <Button
              view="action"
              size="l"
              onClick={sendMessage}
              loading={loading}
              disabled={!messageText.trim() || !selectedAgent || agents.length === 0}
            >
              Отправить
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
