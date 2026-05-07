'use client';

import { useEffect, useState, useCallback } from 'react';
import { Text, Label, Table, Loader, Alert, Button } from '@gravity-ui/uikit';
import type { TableColumnConfig } from '@gravity-ui/uikit';
import { useRouter } from 'next/navigation';
import { conversationsApi } from '@/lib/api';
import type { Conversation } from '@/types';

const statusTheme = (status: string) => {
  switch (status) {
    case 'completed': return 'success' as const;
    case 'error': return 'danger' as const;
    case 'running': return 'warning' as const;
    default: return 'info' as const;
  }
};

const buildColumns = (
  onOpen: (c: Conversation) => void,
): TableColumnConfig<Conversation>[] => [
  {
    id: 'id',
    name: 'ID',
    template: (row) => <span className="mono">{row.id?.slice(0, 8) ?? '—'}…</span>,
  },
  {
    id: 'agentId',
    name: 'Agent ID',
    template: (row) => <span className="mono">{row.agentId?.slice(0, 8) ?? '—'}…</span>,
  },
  {
    id: 'userId',
    name: 'User',
    template: (row) => <Text color="secondary">{row.userId ?? '—'}</Text>,
  },
  {
    id: 'status',
    name: 'Статус',
    template: (row) => (
      <Label theme={statusTheme(row.status)}>{row.status}</Label>
    ),
  },
  {
    id: 'createdAt',
    name: 'Создан',
    template: (row) => (
      <Text variant="caption-2" color="secondary">
        {new Date(row.createdAt).toLocaleString('ru')}
      </Text>
    ),
  },
  {
    id: 'updatedAt',
    name: 'Обновлён',
    template: (row) => (
      <Text variant="caption-2" color="secondary">
        {new Date(row.updatedAt).toLocaleString('ru')}
      </Text>
    ),
  },
  {
    id: 'actions',
    name: '',
    template: (row) => (
      <Button size="s" view="outlined" onClick={(e) => { e.stopPropagation(); onOpen(row); }}>
        Открыть
      </Button>
    ),
  },
];

export default function ConversationsPage() {
  const router = useRouter();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setConversations(await conversationsApi.list());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка загрузки');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const open = (c: Conversation) => router.push(`/conversations/${c.id}`);

  return (
    <div>
      <div className="page-header">
        <div className="page-title-block">
          <Text variant="display-1">💬 Диалоги</Text>
          <Text color="secondary" variant="body-2">История всех разговоров с агентами</Text>
        </div>
        <div className="page-actions">
          <Button view="outlined" onClick={load}>↻ Обновить</Button>
          <Button view="action" onClick={() => router.push('/chat')}>+ Новый диалог</Button>
        </div>
      </div>

      {error && <Alert theme="danger" message={error} style={{ marginBottom: 16 }} />}

      {loading ? (
        <div className="centered"><Loader size="l" /></div>
      ) : conversations.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-emoji">💬</span>
          <Text color="secondary">Диалогов ещё нет</Text>
          <Button view="action" onClick={() => router.push('/chat')}>Начать первый диалог</Button>
        </div>
      ) : (
        <Table
          data={conversations}
          columns={buildColumns(open)}
          onRowClick={open}
        />
      )}
    </div>
  );
}
