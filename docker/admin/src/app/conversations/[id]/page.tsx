'use client';

import { useEffect, useState, useCallback } from 'react';
import { Text, Label, Loader, Alert, Button, Switch, Table } from '@gravity-ui/uikit';
import type { TableColumnConfig } from '@gravity-ui/uikit';
import { useRouter, useParams } from 'next/navigation';
import { conversationsApi } from '@/lib/api';
import type { Conversation, Message, AgentRun } from '@/types';

function formatUsd(value: unknown): string {
  const num = typeof value === 'number' ? value : Number(value ?? 0);
  return Number.isFinite(num) ? num.toFixed(6) : '0.000000';
}

const runColumns: TableColumnConfig<AgentRun>[] = [
  {
    id: 'id',
    name: 'Run ID',
    template: (r) => <span className="mono">{r.id?.slice(0, 8) ?? '—'}…</span>,
  },
  {
    id: 'status',
    name: 'Статус',
    template: (r) => (
      <Label theme={r.status === 'completed' ? 'success' : r.status === 'error' ? 'danger' : 'info'}>
        {r.status}
      </Label>
    ),
  },
  {
    id: 'tokens',
    name: 'Токены',
    template: (r) => (
      <Text variant="caption-2">
        {r.inputTokens ?? 0} → {r.outputTokens ?? 0}
      </Text>
    ),
  },
  {
    id: 'cost',
    name: 'Стоимость',
    template: (r) => (
      <Text variant="caption-2">${formatUsd(r.costUsd)}</Text>
    ),
  },
  {
    id: 'startedAt',
    name: 'Начало',
    template: (r) => (
      <Text variant="caption-2" color="secondary">
        {new Date(r.startedAt).toLocaleString('ru')}
      </Text>
    ),
  },
];

function MessageBubble({ msg }: { msg: Message }) {
  const isUser = msg.role === 'user';
  const isTool = msg.role === 'tool';

  return (
    <div className={`message-bubble message-bubble--${isUser ? 'user' : msg.isInternal ? 'internal' : 'assistant'}`}>
      <div className="message-avatar">
        {isUser ? '👤' : isTool ? '🔧' : '🤖'}
      </div>
      <div>
        <div className="message-body">
          <Text style={{ whiteSpace: 'pre-wrap' }}>{msg.content}</Text>
        </div>
        <div className="message-meta" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Label size="xs" theme={isUser ? 'normal' : isTool ? 'warning' : 'info'}>
            {msg.role}
          </Label>
          {msg.isInternal && <Label size="xs" theme="danger">internal</Label>}
          {msg.toolName && <span className="mono" style={{ fontSize: 11 }}>{msg.toolName}</span>}
          <Text variant="caption-1" color="hint">
            {new Date(msg.createdAt).toLocaleTimeString('ru')}
          </Text>
        </div>
      </div>
    </div>
  );
}

type TabId = 'messages' | 'runs';

export default function ConversationDetailPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();

  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>('messages');
  const [includeInternal, setIncludeInternal] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [conv, msgs, agentRuns] = await Promise.all([
        conversationsApi.get(id),
        conversationsApi.getMessages(id, includeInternal),
        conversationsApi.getRuns(id),
      ]);
      setConversation(conv);
      setMessages(msgs);
      setRuns(agentRuns);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка загрузки');
    } finally {
      setLoading(false);
    }
  }, [id, includeInternal]);

  useEffect(() => { load(); }, [load]);

  return (
    <div>
      <div className="page-header">
        <div className="page-title-block">
          <Button view="flat" size="s" onClick={() => router.push('/conversations')}>
            ← Назад
          </Button>
          <Text variant="display-1" style={{ marginTop: 4 }}>Диалог</Text>
          {conversation && (
            <Text color="secondary" variant="caption-1" className="mono">
              {conversation.id}
            </Text>
          )}
        </div>
        <div className="page-actions">
          <Button view="outlined" onClick={load} size="s">↻ Обновить</Button>
        </div>
      </div>

      {/* Conversation meta */}
      {conversation && (
        <div className="card" style={{ marginBottom: 20, display: 'flex', gap: 24, flexWrap: 'wrap' }}>
          <div>
            <Text variant="caption-2" color="secondary">Статус</Text>
            <br />
            <Label theme={conversation.status === 'completed' ? 'success' : conversation.status === 'error' ? 'danger' : 'info'}>
              {conversation.status}
            </Label>
          </div>
          <div>
            <Text variant="caption-2" color="secondary">Agent ID</Text>
            <br />
            <span className="mono">{conversation.agentId?.slice(0, 12) ?? '—'}…</span>
          </div>
          <div>
            <Text variant="caption-2" color="secondary">User</Text>
            <br />
            <Text>{conversation.userId ?? '—'}</Text>
          </div>
          <div>
            <Text variant="caption-2" color="secondary">Создан</Text>
            <br />
            <Text variant="caption-2">{new Date(conversation.createdAt).toLocaleString('ru')}</Text>
          </div>
          <div>
            <Text variant="caption-2" color="secondary">Запусков</Text>
            <br />
            <Text>{runs.length}</Text>
          </div>
          <div>
            <Text variant="caption-2" color="secondary">Сообщений</Text>
            <br />
            <Text>{messages.length}</Text>
          </div>
        </div>
      )}

      {error && <Alert theme="danger" message={error} style={{ marginBottom: 16 }} />}

      {loading ? (
        <div className="centered"><Loader size="l" /></div>
      ) : (
        <>
          {/* Tabs */}
          <div style={{ display: 'flex', gap: 0, marginBottom: 16, borderBottom: '1px solid var(--g-color-line-generic)' }}>
            {(['messages', 'runs'] as TabId[]).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                style={{
                  padding: '8px 20px',
                  background: 'none',
                  border: 'none',
                  borderBottom: activeTab === tab ? '2px solid var(--g-color-line-brand)' : '2px solid transparent',
                  color: activeTab === tab ? 'var(--g-color-text-primary)' : 'var(--g-color-text-secondary)',
                  cursor: 'pointer',
                  fontSize: 14,
                  marginBottom: -1,
                }}
              >
                {tab === 'messages' ? `Сообщения (${messages.length})` : `Запуски (${runs.length})`}
              </button>
            ))}
          </div>

          {activeTab === 'messages' && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
                <Switch checked={includeInternal} onUpdate={setIncludeInternal} />
                <Text variant="body-2">Показывать внутренние сообщения</Text>
              </div>
              {messages.length === 0 ? (
                <div className="empty-state">
                  <span className="empty-state-emoji">💬</span>
                  <Text color="secondary">Сообщений ещё нет</Text>
                </div>
              ) : (
                <div className="messages-thread">
                  {messages.map((msg) => (
                    <MessageBubble key={msg.id} msg={msg} />
                  ))}
                </div>
              )}
            </>
          )}

          {activeTab === 'runs' && (
            runs.length === 0 ? (
              <div className="empty-state">
                <span className="empty-state-emoji">⚙️</span>
                <Text color="secondary">Запусков ещё нет</Text>
              </div>
            ) : (
              <Table data={runs} columns={runColumns} />
            )
          )}
        </>
      )}
    </div>
  );
}
