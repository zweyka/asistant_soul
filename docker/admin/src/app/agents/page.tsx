'use client';

import { useEffect, useState, useCallback } from 'react';
import {
  Text, Button, Label, Table, Loader, Alert, Modal, TextInput, TextArea, Select,
} from '@gravity-ui/uikit';
import type { TableColumnConfig } from '@gravity-ui/uikit';
import { agentsApi, toolsApi, knowledgeApi } from '@/lib/api';
import type { AgentDefinition, ToolDefinition, KnowledgeSource, CollaborationPolicy } from '@/types';

const MODELS = [
  'gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo',
  'claude-3-5-sonnet-20241022', 'claude-3-haiku-20240307',
  'gemini-1.5-pro', 'gemini-1.5-flash',
  'deepseek-chat', 'deepseek-reasoner',
];

const ROLES = ['standalone', 'supervisor', 'worker'];
const STYLES = ['formal', 'casual', 'creative', 'technical'];
const LANGS = ['ru', 'en'];

interface FormState {
  slug: string;
  name: string;
  description: string;
  systemPrompt: string;
  communicationStyle: string;
  language: string;
  preferredModel: string;
  maxTokens: string;
  temperature: string;
  role: string;
  canDelegateTo: string;
  toolIds: string;
  knowledgeSourceIds: string;
  shortTermTurns: string;
  ragTopK: string;
  dailyBudgetUsd: string;
  monthlyBudgetUsd: string;
}

const emptyForm = (): FormState => ({
  slug: '', name: '', description: '', systemPrompt: '',
  communicationStyle: 'formal', language: 'ru',
  preferredModel: 'gpt-4o', maxTokens: '4096', temperature: '0.7',
  role: 'standalone', canDelegateTo: '', toolIds: '', knowledgeSourceIds: '',
  shortTermTurns: '20', ragTopK: '',
  dailyBudgetUsd: '', monthlyBudgetUsd: '',
});

function agentToForm(a: AgentDefinition): FormState {
  return {
    slug: a.slug,
    name: a.name,
    description: a.description ?? '',
    systemPrompt: a.identity.systemPrompt,
    communicationStyle: a.identity.communicationStyle ?? 'formal',
    language: a.identity.language ?? 'ru',
    preferredModel: a.modelPolicy.preferredModel,
    maxTokens: String(a.modelPolicy.maxTokens ?? 4096),
    temperature: String(a.modelPolicy.temperature ?? 0.7),
    role: a.collaborationPolicy?.role ?? 'standalone',
    canDelegateTo: (a.collaborationPolicy?.canDelegateTo ?? []).join(', '),
    toolIds: (a.toolIds ?? []).join(', '),
    knowledgeSourceIds: (a.knowledgeSourceIds ?? []).join(', '),
    shortTermTurns: String(a.memoryPolicy?.shortTermTurns ?? 20),
    ragTopK: a.memoryPolicy?.ragTopK != null ? String(a.memoryPolicy.ragTopK) : '',
    dailyBudgetUsd: String(a.budgetPolicy?.dailyBudgetUsd ?? ''),
    monthlyBudgetUsd: String(a.budgetPolicy?.monthlyBudgetUsd ?? ''),
  };
}

function formToPayload(f: FormState): Partial<AgentDefinition> {
  return {
    slug: f.slug,
    name: f.name,
    description: f.description || undefined,
    identity: {
      systemPrompt: f.systemPrompt,
      communicationStyle: f.communicationStyle,
      language: f.language,
      responseFormat: 'markdown',
    },
    modelPolicy: {
      preferredModel: f.preferredModel,
      maxTokens: parseInt(f.maxTokens) || 4096,
      temperature: parseFloat(f.temperature) || 0.7,
    },
    collaborationPolicy: {
      role: f.role as CollaborationPolicy['role'],
      canDelegateTo: f.canDelegateTo
        ? f.canDelegateTo.split(',').map((s) => s.trim()).filter(Boolean)
        : [],
    },
    toolIds: f.toolIds
      ? f.toolIds.split(',').map((s) => s.trim()).filter(Boolean)
      : [],
    knowledgeSourceIds: f.knowledgeSourceIds
      ? f.knowledgeSourceIds.split(',').map((s) => s.trim()).filter(Boolean)
      : [],
    memoryPolicy: {
      shortTermTurns: parseInt(f.shortTermTurns, 10) || 20,
      ...(parseInt(f.ragTopK, 10) > 0 ? { ragTopK: parseInt(f.ragTopK, 10) } : {}),
    },
  };
}

function toUpdatePayload(payload: Partial<AgentDefinition>): Partial<AgentDefinition> {
  const { slug, ...rest } = payload;
  return rest;
}

const columns = (
  onEdit: (a: AgentDefinition) => void,
  onDelete: (a: AgentDefinition) => void,
): TableColumnConfig<AgentDefinition>[] => [
  {
    id: 'name',
    name: 'Имя',
    template: (row) => (
      <div>
        <Text>{row.name}</Text>
        <br />
        <Text variant="caption-2" color="secondary">{row.slug}</Text>
      </div>
    ),
  },
  {
    id: 'role',
    name: 'Роль',
    template: (row) => {
      const role = row.collaborationPolicy?.role ?? 'standalone';
      return (
        <Label theme={role === 'supervisor' ? 'warning' : role === 'worker' ? 'info' : 'normal'}>
          {role}
        </Label>
      );
    },
  },
  {
    id: 'model',
    name: 'Модель',
    template: (row) => (
      <span className="mono">{row.modelPolicy.preferredModel}</span>
    ),
  },
  {
    id: 'knowledge',
    name: 'Знания',
    template: (row) => {
      const n = row.knowledgeSourceIds?.length ?? 0;
      return (
        <Text variant="caption-2" color={n ? 'info' : 'secondary'}>
          {n ? `${n} источн.` : '—'}
        </Text>
      );
    },
  },
  {
    id: 'status',
    name: 'Статус',
    template: (row) => (
      <Label theme={row.isActive ? 'success' : 'danger'}>
        {row.isActive ? 'active' : 'inactive'}
      </Label>
    ),
  },
  {
    id: 'createdAt',
    name: 'Создан',
    template: (row) => (
      <Text variant="caption-2" color="secondary">
        {new Date(row.createdAt).toLocaleDateString('ru')}
      </Text>
    ),
  },
  {
    id: 'actions',
    name: '',
    template: (row) => (
      <div style={{ display: 'flex', gap: 8 }}>
        <Button size="s" view="outlined" onClick={(e) => { e.stopPropagation(); onEdit(row); }}>
          Изменить
        </Button>
        <Button size="s" view="outlined-danger" onClick={(e) => { e.stopPropagation(); onDelete(row); }}>
          Удалить
        </Button>
      </div>
    ),
  },
];

export default function AgentsPage() {
  const [agents, setAgents] = useState<AgentDefinition[]>([]);
  const [tools, setTools] = useState<ToolDefinition[]>([]);
  const [knowledgeSources, setKnowledgeSources] = useState<KnowledgeSource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<AgentDefinition | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [agentsData, toolsData, ksData] = await Promise.all([
        agentsApi.list(),
        toolsApi.list(),
        knowledgeApi.listSources().catch(() => [] as KnowledgeSource[]),
      ]);
      setAgents(agentsData);
      setTools(toolsData);
      setKnowledgeSources(ksData);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm());
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (a: AgentDefinition) => {
    setEditingId(a.id);
    setForm(agentToForm(a));
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.slug || !form.name || !form.systemPrompt) {
      setFormError('Заполните обязательные поля: slug, имя, system prompt');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editingId) {
        await agentsApi.update(editingId, toUpdatePayload(formToPayload(form)));
      } else {
        await agentsApi.create(formToPayload(form));
      }
      setModalOpen(false);
      await load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Ошибка сохранения');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await agentsApi.delete(deleteTarget.id);
      setDeleteTarget(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка удаления');
    }
  };

  const set = (k: keyof FormState) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const selectedKnowledgeIdSet = () =>
    new Set(form.knowledgeSourceIds.split(',').map((s) => s.trim()).filter(Boolean));

  const toggleKnowledgeSource = (sourceId: string) => {
    const setIds = selectedKnowledgeIdSet();
    if (setIds.has(sourceId)) setIds.delete(sourceId);
    else setIds.add(sourceId);
    setForm((f) => ({ ...f, knowledgeSourceIds: Array.from(setIds).join(', ') }));
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-title-block">
          <Text variant="display-1">🤖 Агенты</Text>
          <Text color="secondary" variant="body-2">Управление определениями агентов</Text>
        </div>
        <div className="page-actions">
          <Button view="action" onClick={openCreate}>+ Создать агента</Button>
        </div>
      </div>

      {error && <Alert theme="danger" message={error} style={{ marginBottom: 16 }} />}

      {loading ? (
        <div className="centered"><Loader size="l" /></div>
      ) : agents.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-emoji">🤖</span>
          <Text color="secondary">Агентов ещё нет</Text>
          <Button view="action" onClick={openCreate}>Создать первого агента</Button>
        </div>
      ) : (
        <Table
          data={agents}
          columns={columns(openEdit, setDeleteTarget)}
        />
      )}

      {/* Create / Edit Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)}>
        <div className="modal-content">
          <div className="modal-title">
            <Text variant="subheader-3">{editingId ? 'Редактировать агента' : 'Новый агент'}</Text>
          </div>

          {formError && <Alert theme="danger" message={formError} />}

          <div className="form-grid">
            <div className="form-field">
              <label>Slug *</label>
              <TextInput
                value={form.slug}
                onUpdate={set('slug')}
                placeholder="my-agent"
                disabled={!!editingId}
              />
            </div>
            <div className="form-field">
              <label>Имя *</label>
              <TextInput value={form.name} onUpdate={set('name')} placeholder="Мой агент" />
            </div>
            <div className="form-field form-field--full">
              <label>Описание</label>
              <TextInput value={form.description} onUpdate={set('description')} placeholder="Краткое описание" />
            </div>
            <div className="form-field form-field--full">
              <label>System Prompt *</label>
              <TextArea
                value={form.systemPrompt}
                onUpdate={set('systemPrompt')}
                rows={5}
                placeholder="Ты — ..."
              />
            </div>
            <div className="form-field">
              <label>Стиль общения</label>
              <Select
                value={[form.communicationStyle]}
                onUpdate={(v) => set('communicationStyle')(v[0])}
                options={STYLES.map((s) => ({ value: s, content: s }))}
                width="max"
              />
            </div>
            <div className="form-field">
              <label>Язык</label>
              <Select
                value={[form.language]}
                onUpdate={(v) => set('language')(v[0])}
                options={LANGS.map((l) => ({ value: l, content: l }))}
                width="max"
              />
            </div>
            <div className="form-field">
              <label>Модель</label>
              <Select
                value={[form.preferredModel]}
                onUpdate={(v) => set('preferredModel')(v[0])}
                options={MODELS.map((m) => ({ value: m, content: m }))}
                width="max"
              />
            </div>
            <div className="form-field">
              <label>Max Tokens</label>
              <TextInput value={form.maxTokens} onUpdate={set('maxTokens')} type="number" />
            </div>
            <div className="form-field">
              <label>Temperature (0–2)</label>
              <TextInput value={form.temperature} onUpdate={set('temperature')} type="number" />
            </div>
            <div className="form-field">
              <label>Роль</label>
              <Select
                value={[form.role]}
                onUpdate={(v) => set('role')(v[0])}
                options={ROLES.map((r) => ({ value: r, content: r }))}
                width="max"
              />
            </div>
            <div className="form-field form-field--full">
              <label>Делегировать агентам (slug через запятую)</label>
              <TextInput
                value={form.canDelegateTo}
                onUpdate={set('canDelegateTo')}
                placeholder="copywriter-agent, designer-agent"
              />
            </div>
            <div className="form-field form-field--full">
              <label>Инструменты (tool id через запятую)</label>
              <TextInput
                value={form.toolIds}
                onUpdate={set('toolIds')}
                placeholder="id1, id2"
              />
              <Text variant="caption-2" color="secondary">
                Доступные инструменты: {tools.map((t) => `${t.displayName} (${t.id})`).join(', ') || 'нет'}
              </Text>
            </div>
            <div className="form-field form-field--full">
              <label>База знаний</label>
              <Text variant="caption-2" color="secondary" style={{ marginBottom: 8 }}>
                Выберите источники — их UUID подставятся в поле ниже. Индекс «indexed» даёт чанки для RAG.
              </Text>
              {knowledgeSources.length === 0 ? (
                <Text variant="caption-2" color="hint">Нет источников — создайте в разделе «База знаний»</Text>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                  {knowledgeSources.map((ks) => {
                    const on = selectedKnowledgeIdSet().has(ks.id);
                    return (
                      <Button
                        key={ks.id}
                        size="s"
                        view={on ? 'action' : 'outlined'}
                        onClick={() => toggleKnowledgeSource(ks.id)}
                      >
                        {ks.name}
                      </Button>
                    );
                  })}
                </div>
              )}
              <TextInput
                value={form.knowledgeSourceIds}
                onUpdate={set('knowledgeSourceIds')}
                placeholder="uuid источников через запятую"
              />
            </div>
            <div className="form-field">
              <label>История (сообщений в контексте)</label>
              <TextInput value={form.shortTermTurns} onUpdate={set('shortTermTurns')} type="number" />
            </div>
            <div className="form-field">
              <label>RAG: чанков из знаний (пусто = 8)</label>
              <TextInput value={form.ragTopK} onUpdate={set('ragTopK')} type="number" placeholder="8" />
            </div>
            <div className="form-field">
              <label>Дневной бюджет (USD)</label>
              <TextInput value={form.dailyBudgetUsd} onUpdate={set('dailyBudgetUsd')} type="number" placeholder="10.00" />
            </div>
            <div className="form-field">
              <label>Месячный бюджет (USD)</label>
              <TextInput value={form.monthlyBudgetUsd} onUpdate={set('monthlyBudgetUsd')} type="number" placeholder="100.00" />
            </div>
          </div>

          <div className="form-actions">
            <Button view="outlined" onClick={() => setModalOpen(false)} disabled={saving}>Отмена</Button>
            <Button view="action" onClick={handleSave} loading={saving}>
              {editingId ? 'Сохранить' : 'Создать'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete Confirmation */}
      <Modal open={!!deleteTarget} onClose={() => setDeleteTarget(null)}>
        <div className="modal-content" style={{ minWidth: 360 }}>
          <Text variant="subheader-3">Удалить агента?</Text>
          <Text color="secondary">
            Вы уверены, что хотите удалить агента <strong>{deleteTarget?.name}</strong> ({deleteTarget?.slug})?
          </Text>
          <div className="form-actions">
            <Button view="outlined" onClick={() => setDeleteTarget(null)}>Отмена</Button>
            <Button view="outlined-danger" onClick={handleDelete}>Удалить</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
