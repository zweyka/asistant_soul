'use client';

import { useEffect, useState, useCallback } from 'react';
import { Text, Label, Table, Loader, Alert } from '@gravity-ui/uikit';
import type { TableColumnConfig } from '@gravity-ui/uikit';
import { useRouter } from 'next/navigation';
import { agentsApi, toolsApi, conversationsApi, budgetApi, DEFAULT_TENANT } from '@/lib/api';
import type { AgentDefinition, Conversation, BudgetUsage, BudgetAccount } from '@/types';

interface Stats {
  agents: number;
  tools: number;
  conversations: number;
  dailySpent: number;
  monthlySpent: number;
}

const conversationColumns: TableColumnConfig<Conversation>[] = [
  {
    id: 'id',
    name: 'ID',
    template: (row) => (
      <span className="mono">{row.id?.slice(0, 8) ?? '—'}…</span>
    ),
  },
  {
    id: 'agentId',
    name: 'Agent ID',
    template: (row) => (
      <span className="mono">{row.agentId?.slice(0, 8) ?? '—'}…</span>
    ),
  },
  {
    id: 'userId',
    name: 'User',
    template: (row) => (
      <Text color="secondary">{row.userId ?? '—'}</Text>
    ),
  },
  {
    id: 'status',
    name: 'Статус',
    template: (row) => (
      <Label theme={row.status === 'completed' ? 'success' : row.status === 'error' ? 'danger' : 'info'}>
        {row.status}
      </Label>
    ),
  },
  {
    id: 'createdAt',
    name: 'Создан',
    template: (row) => (
      <Text color="secondary" variant="caption-2">
        {new Date(row.createdAt).toLocaleString('ru')}
      </Text>
    ),
  },
];

export default function DashboardPage() {
  const router = useRouter();
  const [stats, setStats] = useState<Stats | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [budget, setBudget] = useState<BudgetUsage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [agents, tools, convs, bud] = await Promise.allSettled([
        agentsApi.list(),
        toolsApi.list(),
        conversationsApi.list(),
        budgetApi.getUsage(),
      ]);

      const budgetVal = bud.status === 'fulfilled' ? bud.value : null;
      setStats({
        agents: agents.status === 'fulfilled' ? agents.value.length : 0,
        tools: tools.status === 'fulfilled' ? tools.value.length : 0,
        conversations: convs.status === 'fulfilled' ? convs.value.length : 0,
        dailySpent: Number(budgetVal?.daily?.spentUsd ?? 0),
        monthlySpent: Number(budgetVal?.monthly?.spentUsd ?? 0),
      });

      if (convs.status === 'fulfilled') {
        setConversations(convs.value.slice(0, 10));
      }
      if (bud.status === 'fulfilled') {
        setBudget(bud.value as BudgetUsage);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка загрузки данных');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return (
      <div className="centered">
        <Loader size="l" />
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div className="page-title-block">
          <Text variant="display-1">Dashboard</Text>
          <Text color="secondary" variant="body-2">
            Tenant: <strong>{DEFAULT_TENANT}</strong>
          </Text>
        </div>
      </div>

      {error && (
        <Alert
          theme="danger"
          message={`Ошибка: ${error}`}
          style={{ marginBottom: 24 }}
        />
      )}

      {/* Stats */}
      <div className="stats-grid">
        <div className="stat-card" onClick={() => router.push('/agents')} style={{ cursor: 'pointer' }}>
          <span className="stat-card-emoji">🤖</span>
          <div className="stat-card-value">{stats?.agents ?? 0}</div>
          <div className="stat-card-label">Агентов</div>
        </div>
        <div className="stat-card" onClick={() => router.push('/tools')} style={{ cursor: 'pointer' }}>
          <span className="stat-card-emoji">🔧</span>
          <div className="stat-card-value">{stats?.tools ?? 0}</div>
          <div className="stat-card-label">Инструментов</div>
        </div>
        <div className="stat-card" onClick={() => router.push('/conversations')} style={{ cursor: 'pointer' }}>
          <span className="stat-card-emoji">💬</span>
          <div className="stat-card-value">{stats?.conversations ?? 0}</div>
          <div className="stat-card-label">Диалогов</div>
        </div>
        <div className="stat-card" onClick={() => router.push('/budget')} style={{ cursor: 'pointer' }}>
          <span className="stat-card-emoji">📅</span>
          <div className="stat-card-value">${stats?.dailySpent?.toFixed(4) ?? '0.0000'}</div>
          <div className="stat-card-label">Потрачено сегодня</div>
        </div>
        <div className="stat-card" onClick={() => router.push('/budget')} style={{ cursor: 'pointer' }}>
          <span className="stat-card-emoji">💰</span>
          <div className="stat-card-value">${stats?.monthlySpent?.toFixed(4) ?? '0.0000'}</div>
          <div className="stat-card-label">Потрачено за месяц</div>
        </div>
        {budget?.daily?.reservedUsd !== undefined && (
          <div className="stat-card">
            <span className="stat-card-emoji">🔒</span>
            <div className="stat-card-value">${Number(budget.daily.reservedUsd).toFixed(4)}</div>
            <div className="stat-card-label">В резерве (день)</div>
          </div>
        )}
      </div>

      {/* Recent conversations */}
      <div className="section">
        <div className="section-header">
          <Text variant="subheader-3">Последние диалоги</Text>
        </div>
        {conversations.length === 0 ? (
          <div className="empty-state">
            <span className="empty-state-emoji">💬</span>
            <Text color="secondary">Диалогов ещё нет. Запустите первый в разделе Чат.</Text>
          </div>
        ) : (
          <Table
            data={conversations}
            columns={conversationColumns}
            onRowClick={(row) => router.push(`/conversations/${row.id}`)}
          />
        )}
      </div>
    </div>
  );
}
