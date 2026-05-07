'use client';

import { useEffect, useState, useCallback } from 'react';
import {
  Text, Button, Label, Table, Loader, Alert, Modal, TextInput, TextArea, Select,
} from '@gravity-ui/uikit';
import type { TableColumnConfig } from '@gravity-ui/uikit';
import { toolsApi } from '@/lib/api';
import type { ToolDefinition } from '@/types';

const EXECUTOR_TYPES = ['local', 'http', 'mcp'];
const SIDE_EFFECTS = ['none', 'read', 'write'];
const CATEGORIES = ['delegation', 'search', 'data', 'communication', 'utility', 'other'];

interface FormState {
  name: string;
  displayName: string;
  description: string;
  category: string;
  executorType: string;
  executorConfigJson: string;
  inputSchemaJson: string;
  outputSchemaJson: string;
  sideEffectLevel: string;
  timeoutMs: string;
}

const emptyForm = (): FormState => ({
  name: '',
  displayName: '',
  description: '',
  category: 'utility',
  executorType: 'http',
  executorConfigJson: JSON.stringify({ url: 'https://api.example.com/action', method: 'POST' }, null, 2),
  inputSchemaJson: JSON.stringify({
    type: 'object',
    required: ['query'],
    properties: { query: { type: 'string', description: 'Input query' } },
  }, null, 2),
  outputSchemaJson: JSON.stringify({
    type: 'object',
    properties: { result: { type: 'string' } },
  }, null, 2),
  sideEffectLevel: 'read',
  timeoutMs: '30000',
});

function toolToForm(t: ToolDefinition): FormState {
  return {
    name: t.name,
    displayName: t.displayName,
    description: t.description,
    category: t.category ?? 'utility',
    executorType: t.executorType,
    executorConfigJson: JSON.stringify(t.executorConfig, null, 2),
    inputSchemaJson: JSON.stringify(t.inputSchema, null, 2),
    outputSchemaJson: JSON.stringify(t.outputSchema ?? {}, null, 2),
    sideEffectLevel: t.sideEffectLevel ?? 'read',
    timeoutMs: String(t.timeoutMs ?? 30000),
  };
}

function formToPayload(f: FormState): Partial<ToolDefinition> {
  return {
    name: f.name,
    displayName: f.displayName,
    description: f.description,
    category: f.category,
    executorType: f.executorType as ToolDefinition['executorType'],
    executorConfig: JSON.parse(f.executorConfigJson),
    inputSchema: JSON.parse(f.inputSchemaJson),
    outputSchema: JSON.parse(f.outputSchemaJson),
    sideEffectLevel: f.sideEffectLevel as ToolDefinition['sideEffectLevel'],
    timeoutMs: parseInt(f.timeoutMs) || 30000,
  };
}

const buildColumns = (
  onEdit: (t: ToolDefinition) => void,
  onDelete: (t: ToolDefinition) => void,
): TableColumnConfig<ToolDefinition>[] => [
  {
    id: 'displayName',
    name: 'Инструмент',
    template: (row) => (
      <div>
        <Text>{row.displayName}</Text>
        <br />
        <Text variant="caption-2" color="secondary" className="mono">{row.name}</Text>
      </div>
    ),
  },
  {
    id: 'category',
    name: 'Категория',
    template: (row) => <Label>{row.category ?? '—'}</Label>,
  },
  {
    id: 'executorType',
    name: 'Тип',
    template: (row) => (
      <Label theme={row.executorType === 'local' ? 'success' : row.executorType === 'http' ? 'info' : 'warning'}>
        {row.executorType}
      </Label>
    ),
  },
  {
    id: 'sideEffectLevel',
    name: 'Side-effect',
    template: (row) => (
      <Label theme={row.sideEffectLevel === 'write' ? 'danger' : row.sideEffectLevel === 'read' ? 'warning' : 'normal'}>
        {row.sideEffectLevel ?? 'none'}
      </Label>
    ),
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

export default function ToolsPage() {
  const [tools, setTools] = useState<ToolDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<ToolDefinition | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setTools(await toolsApi.list());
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

  const openEdit = (t: ToolDefinition) => {
    setEditingId(t.id);
    setForm(toolToForm(t));
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.name || !form.displayName || !form.description) {
      setFormError('Заполните обязательные поля: name, displayName, description');
      return;
    }
    try {
      JSON.parse(form.executorConfigJson);
      JSON.parse(form.inputSchemaJson);
      JSON.parse(form.outputSchemaJson);
    } catch {
      setFormError('Ошибка в JSON полях — проверьте синтаксис');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editingId) {
        await toolsApi.update(editingId, formToPayload(form));
      } else {
        await toolsApi.create(formToPayload(form));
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
      await toolsApi.delete(deleteTarget.id);
      setDeleteTarget(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка удаления');
    }
  };

  const set = (k: keyof FormState) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <div>
      <div className="page-header">
        <div className="page-title-block">
          <Text variant="display-1">🔧 Инструменты</Text>
          <Text color="secondary" variant="body-2">Управление инструментами агентов</Text>
        </div>
        <div className="page-actions">
          <Button view="action" onClick={openCreate}>+ Создать инструмент</Button>
        </div>
      </div>

      {error && <Alert theme="danger" message={error} style={{ marginBottom: 16 }} />}

      {loading ? (
        <div className="centered"><Loader size="l" /></div>
      ) : tools.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-emoji">🔧</span>
          <Text color="secondary">Инструментов ещё нет</Text>
          <Button view="action" onClick={openCreate}>Создать первый инструмент</Button>
        </div>
      ) : (
        <Table data={tools} columns={buildColumns(openEdit, setDeleteTarget)} />
      )}

      {/* Create / Edit Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)}>
        <div className="modal-content" style={{ maxWidth: 740 }}>
          <div className="modal-title">
            <Text variant="subheader-3">{editingId ? 'Редактировать инструмент' : 'Новый инструмент'}</Text>
          </div>

          {formError && <Alert theme="danger" message={formError} />}

          <div className="form-grid">
            <div className="form-field">
              <label>Name * (snake_case)</label>
              <TextInput value={form.name} onUpdate={set('name')} placeholder="search_web" />
            </div>
            <div className="form-field">
              <label>Display Name *</label>
              <TextInput value={form.displayName} onUpdate={set('displayName')} placeholder="Поиск в интернете" />
            </div>
            <div className="form-field form-field--full">
              <label>Описание *</label>
              <TextInput value={form.description} onUpdate={set('description')} placeholder="Что делает инструмент" />
            </div>
            <div className="form-field">
              <label>Категория</label>
              <Select
                value={[form.category]}
                onUpdate={(v) => set('category')(v[0])}
                options={CATEGORIES.map((c) => ({ value: c, content: c }))}
                width="max"
              />
            </div>
            <div className="form-field">
              <label>Тип исполнителя</label>
              <Select
                value={[form.executorType]}
                onUpdate={(v) => set('executorType')(v[0])}
                options={EXECUTOR_TYPES.map((e) => ({ value: e, content: e }))}
                width="max"
              />
            </div>
            <div className="form-field">
              <label>Side-effect уровень</label>
              <Select
                value={[form.sideEffectLevel]}
                onUpdate={(v) => set('sideEffectLevel')(v[0])}
                options={SIDE_EFFECTS.map((s) => ({ value: s, content: s }))}
                width="max"
              />
            </div>
            <div className="form-field">
              <label>Timeout (ms)</label>
              <TextInput value={form.timeoutMs} onUpdate={set('timeoutMs')} type="number" />
            </div>
            <div className="form-field form-field--full">
              <label>Executor Config (JSON)</label>
              <TextArea value={form.executorConfigJson} onUpdate={set('executorConfigJson')} rows={4} />
            </div>
            <div className="form-field form-field--full">
              <label>Input Schema (JSON Schema)</label>
              <TextArea value={form.inputSchemaJson} onUpdate={set('inputSchemaJson')} rows={6} />
            </div>
            <div className="form-field form-field--full">
              <label>Output Schema (JSON Schema)</label>
              <TextArea value={form.outputSchemaJson} onUpdate={set('outputSchemaJson')} rows={4} />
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
          <Text variant="subheader-3">Удалить инструмент?</Text>
          <Text color="secondary">
            Вы уверены, что хотите удалить <strong>{deleteTarget?.displayName}</strong> ({deleteTarget?.name})?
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
