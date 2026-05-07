'use client';

import { useEffect, useState, useCallback } from 'react';
import { Text, Loader, Alert, Button, Table, Label } from '@gravity-ui/uikit';
import type { TableColumnConfig } from '@gravity-ui/uikit';
import { budgetApi, agentsApi } from '@/lib/api';
import type { BudgetUsage, BudgetAccount, AgentDefinition } from '@/types';

interface AgentBudgetRow {
  agent: AgentDefinition;
  usage: BudgetUsage | null;
}

const agentBudgetColumns: TableColumnConfig<AgentBudgetRow>[] = [
  {
    id: 'agent',
    name: 'Агент',
    template: (row) => (
      <div>
        <Text>{row.agent.name}</Text>
        <br />
        <Text variant="caption-2" color="secondary">{row.agent.slug}</Text>
      </div>
    ),
  },
  {
    id: 'daily_spent',
    name: 'Потрачено (день)',
    template: (row) => (
      <Text>${Number(row.usage?.daily?.spentUsd ?? 0).toFixed(6)}</Text>
    ),
  },
  {
    id: 'daily_reserved',
    name: 'Резерв (день)',
    template: (row) => (
      <Text color="secondary">${Number(row.usage?.daily?.reservedUsd ?? 0).toFixed(6)}</Text>
    ),
  },
  {
    id: 'monthly_spent',
    name: 'Потрачено (месяц)',
    template: (row) => (
      <Text>${Number(row.usage?.monthly?.spentUsd ?? 0).toFixed(6)}</Text>
    ),
  },
  {
    id: 'daily_limit',
    name: 'Дневной лимит',
    template: (row) => {
      const limit = row.usage?.daily?.limitUsd;
      const spent = Number(row.usage?.daily?.spentUsd ?? 0);
      if (!limit) return <Text color="secondary">—</Text>;
      const pct = Math.min((spent / Number(limit)) * 100, 100);
      return (
        <div>
          <Text>${Number(limit).toFixed(2)}</Text>
          <div style={{ marginTop: 4 }}>
            <UsageBar spent={spent} limit={Number(limit)} />
          </div>
        </div>
      );
    },
  },
  {
    id: 'monthly_limit',
    name: 'Месячный лимит',
    template: (row) => {
      const limit = row.usage?.monthly?.limitUsd;
      const spent = Number(row.usage?.monthly?.spentUsd ?? 0);
      if (!limit) return <Text color="secondary">—</Text>;
      return (
        <div>
          <Text>${Number(limit).toFixed(2)}</Text>
          <div style={{ marginTop: 4 }}>
            <UsageBar spent={spent} limit={Number(limit)} />
          </div>
        </div>
      );
    },
  },
];

function UsageBar({ spent, limit }: { spent: number; limit: number }) {
  if (!limit || limit <= 0) return null;
  const pct = Math.min((spent / limit) * 100, 100);
  const color = pct > 90 ? '#ef4444' : pct > 70 ? '#f59e0b' : '#22c55e';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <div style={{ flex: 1, height: 4, borderRadius: 2, background: 'var(--g-color-base-simple-hover)' }}>
        <div style={{ height: '100%', width: `${pct}%`, borderRadius: 2, background: color, transition: 'width 0.3s' }} />
      </div>
      <Text variant="caption-2" color="secondary">{pct.toFixed(0)}%</Text>
    </div>
  );
}

function AccountCard({ account, label }: { account: BudgetAccount | null; label: string }) {
  if (!account) {
    return (
      <div className="stat-card">
        <Text variant="caption-2" color="secondary">{label}</Text>
        <div className="stat-card-value">—</div>
        <div className="stat-card-label">нет данных</div>
      </div>
    );
  }
  return (
    <div className="stat-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <Text variant="caption-2" color="secondary">{label}</Text>
        <Label size="xs" theme={account.limitMode === 'hard_limit' ? 'danger' : 'warning'}>
          {account.limitMode}
        </Label>
      </div>
      <div className="stat-card-value">${Number(account.spentUsd).toFixed(6)}</div>
      <div className="stat-card-label">потрачено из ${Number(account.limitUsd).toFixed(2)}</div>
      {account.limitUsd > 0 && (
        <UsageBar spent={Number(account.spentUsd)} limit={Number(account.limitUsd)} />
      )}
      <div style={{ marginTop: 8 }}>
        <Text variant="caption-2" color="secondary">
          резерв: ${Number(account.reservedUsd).toFixed(6)}
        </Text>
      </div>
    </div>
  );
}

export default function BudgetPage() {
  const [globalUsage, setGlobalUsage] = useState<BudgetUsage | null>(null);
  const [agentRows, setAgentRows] = useState<AgentBudgetRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [usage, agents] = await Promise.all([
        budgetApi.getUsage(),
        agentsApi.list(),
      ]);
      setGlobalUsage(usage);

      const rows = await Promise.all(
        agents.map(async (agent) => {
          try {
            const agentUsage = await budgetApi.getAgentUsage(agent.id);
            return { agent, usage: agentUsage };
          } catch {
            return { agent, usage: null };
          }
        }),
      );
      setAgentRows(rows);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка загрузки');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <div>
      <div className="page-header">
        <div className="page-title-block">
          <Text variant="display-1">💰 Бюджет</Text>
          <Text color="secondary" variant="body-2">Отслеживание расходов на LLM</Text>
        </div>
        <div className="page-actions">
          <Button view="outlined" onClick={load}>↻ Обновить</Button>
        </div>
      </div>

      {error && <Alert theme="danger" message={error} style={{ marginBottom: 16 }} />}

      {loading ? (
        <div className="centered"><Loader size="l" /></div>
      ) : (
        <>
          {/* Global summary */}
          <div className="section">
            <div className="section-header">
              <Text variant="subheader-3">Глобальный бюджет тенанта</Text>
            </div>
            <div className="stats-grid">
              <AccountCard account={globalUsage?.daily ?? null} label="Дневной" />
              <AccountCard account={globalUsage?.monthly ?? null} label="Месячный" />
            </div>
          </div>

          {/* Per-agent */}
          <div className="section">
            <div className="section-header">
              <Text variant="subheader-3">Расходы по агентам</Text>
            </div>
            {agentRows.length === 0 ? (
              <div className="empty-state">
                <span className="empty-state-emoji">🤖</span>
                <Text color="secondary">Агентов ещё нет</Text>
              </div>
            ) : (
              <Table data={agentRows} columns={agentBudgetColumns} />
            )}
          </div>
        </>
      )}
    </div>
  );
}
