'use client';

import { useState, useCallback } from 'react';
import {
  Text, Button, Label, Loader, Alert, Modal, TextInput, TextArea, Select,
} from '@gravity-ui/uikit';
import { knowledgeApi } from '@/lib/api';
import type { KnowledgeSource } from '@/types';

interface SourceForm {
  name: string;
  description: string;
  sourceType: string;
  chunkSize: string;
  chunkOverlap: string;
}

const emptySourceForm = (): SourceForm => ({
  name: '',
  description: '',
  sourceType: 'text',
  chunkSize: '500',
  chunkOverlap: '50',
});

const SOURCE_TYPES = ['text', 'url', 'file'];

export default function KnowledgePage() {
  const [sources, setSources] = useState<KnowledgeSource[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Create source modal
  const [createOpen, setCreateOpen] = useState(false);
  const [sourceForm, setSourceForm] = useState<SourceForm>(emptySourceForm());
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Index text modal
  const [indexOpen, setIndexOpen] = useState(false);
  const [indexSourceId, setIndexSourceId] = useState('');
  const [indexText, setIndexText] = useState('');
  const [indexing, setIndexing] = useState(false);
  const [indexError, setIndexError] = useState<string | null>(null);

  const clearSuccess = useCallback(() => {
    setTimeout(() => setSuccessMsg(null), 4000);
  }, []);

  const handleCreateSource = async () => {
    if (!sourceForm.name) {
      setCreateError('Введите название источника');
      return;
    }
    setCreating(true);
    setCreateError(null);
    try {
      const source = await knowledgeApi.createSource({
        name: sourceForm.name,
        description: sourceForm.description || undefined,
        sourceType: sourceForm.sourceType as KnowledgeSource['sourceType'],
        sourceConfig: {},
        indexingConfig: {
          chunkSize: parseInt(sourceForm.chunkSize) || 500,
          chunkOverlap: parseInt(sourceForm.chunkOverlap) || 50,
        },
      });
      setSources((prev) => [...prev, source]);
      setCreateOpen(false);
      setSourceForm(emptySourceForm());
      setSuccessMsg(`Источник «${source.name}» создан (ID: ${source.id})`);
      clearSuccess();
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : 'Ошибка создания');
    } finally {
      setCreating(false);
    }
  };

  const handleIndexText = async () => {
    if (!indexSourceId || !indexText.trim()) {
      setIndexError('Введите Source ID и текст');
      return;
    }
    setIndexing(true);
    setIndexError(null);
    try {
      const result = await knowledgeApi.indexText(indexSourceId, indexText.trim());
      setIndexOpen(false);
      setIndexSourceId('');
      setIndexText('');
      setSuccessMsg(`Индексировано! Создано чанков: ${result.chunksCreated}`);
      clearSuccess();
    } catch (e) {
      setIndexError(e instanceof Error ? e.message : 'Ошибка индексации');
    } finally {
      setIndexing(false);
    }
  };

  const sf = (k: keyof SourceForm) => (v: string) => setSourceForm((f) => ({ ...f, [k]: v }));

  return (
    <div>
      <div className="page-header">
        <div className="page-title-block">
          <Text variant="display-1">📚 База знаний</Text>
          <Text color="secondary" variant="body-2">Управление источниками знаний (RAG)</Text>
        </div>
        <div className="page-actions">
          <Button view="outlined" onClick={() => setIndexOpen(true)}>
            📥 Индексировать текст
          </Button>
          <Button view="action" onClick={() => setCreateOpen(true)}>
            + Создать источник
          </Button>
        </div>
      </div>

      {error && <Alert theme="danger" message={error} style={{ marginBottom: 16 }} />}
      {successMsg && <Alert theme="success" message={successMsg} style={{ marginBottom: 16 }} />}

      {/* Created sources list */}
      {sources.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-emoji">📚</span>
          <Text color="secondary">Источников знаний ещё нет</Text>
          <Text color="hint" variant="caption-2" style={{ maxWidth: 400, textAlign: 'center' }}>
            Создайте источник, затем загрузите в него текст через «Индексировать текст»
          </Text>
          <Button view="action" onClick={() => setCreateOpen(true)} style={{ marginTop: 8 }}>
            Создать первый источник
          </Button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16 }}>
          {sources.map((src) => (
            <div key={src.id} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                <Text variant="subheader-2">{src.name}</Text>
                <Label theme={src.status === 'indexed' ? 'success' : src.status === 'error' ? 'danger' : 'info'}>
                  {src.status}
                </Label>
              </div>
              {src.description && (
                <Text color="secondary" variant="body-2" style={{ marginBottom: 8 }}>
                  {src.description}
                </Text>
              )}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                <Label size="xs">{src.sourceType}</Label>
                {src.chunkCount != null && (
                  <Label size="xs" theme="info">{src.chunkCount} чанков</Label>
                )}
              </div>
              <Text variant="caption-2" color="hint" className="mono">{src.id}</Text>
              <br />
              <Button
                size="s"
                view="outlined"
                style={{ marginTop: 10 }}
                onClick={() => {
                  setIndexSourceId(src.id);
                  setIndexOpen(true);
                }}
              >
                Загрузить текст
              </Button>
            </div>
          ))}
        </div>
      )}

      {/* Create source modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)}>
        <div className="modal-content">
          <div className="modal-title">
            <Text variant="subheader-3">Новый источник знаний</Text>
          </div>
          {createError && <Alert theme="danger" message={createError} />}
          <div className="form-grid">
            <div className="form-field form-field--full">
              <label>Название *</label>
              <TextInput value={sourceForm.name} onUpdate={sf('name')} placeholder="Brand Guidelines" />
            </div>
            <div className="form-field form-field--full">
              <label>Описание</label>
              <TextInput value={sourceForm.description} onUpdate={sf('description')} placeholder="Краткое описание" />
            </div>
            <div className="form-field">
              <label>Тип источника</label>
              <Select
                value={[sourceForm.sourceType]}
                onUpdate={(v) => sf('sourceType')(v[0])}
                options={SOURCE_TYPES.map((t) => ({ value: t, content: t }))}
                width="max"
              />
            </div>
            <div className="form-field">
              <label>Размер чанка</label>
              <TextInput value={sourceForm.chunkSize} onUpdate={sf('chunkSize')} type="number" />
            </div>
            <div className="form-field">
              <label>Перекрытие чанков</label>
              <TextInput value={sourceForm.chunkOverlap} onUpdate={sf('chunkOverlap')} type="number" />
            </div>
          </div>
          <div className="form-actions">
            <Button view="outlined" onClick={() => setCreateOpen(false)} disabled={creating}>Отмена</Button>
            <Button view="action" onClick={handleCreateSource} loading={creating}>Создать</Button>
          </div>
        </div>
      </Modal>

      {/* Index text modal */}
      <Modal open={indexOpen} onClose={() => setIndexOpen(false)}>
        <div className="modal-content">
          <div className="modal-title">
            <Text variant="subheader-3">Индексировать текст</Text>
          </div>
          {indexError && <Alert theme="danger" message={indexError} />}
          <div className="form-grid form-grid--single">
            <div className="form-field">
              <label>Source ID *</label>
              <TextInput
                value={indexSourceId}
                onUpdate={setIndexSourceId}
                placeholder="uuid источника"
              />
              {sources.length > 0 && (
                <Text variant="caption-2" color="hint">
                  Доступные ID: {sources.map((s) => s.id.slice(0, 8) + '…').join(', ')}
                </Text>
              )}
            </div>
            <div className="form-field">
              <label>Текст для индексации *</label>
              <TextArea
                value={indexText}
                onUpdate={setIndexText}
                rows={10}
                placeholder="Вставьте текст для разбивки на чанки и индексации..."
              />
            </div>
          </div>
          <div className="form-actions">
            <Button view="outlined" onClick={() => setIndexOpen(false)} disabled={indexing}>Отмена</Button>
            <Button view="action" onClick={handleIndexText} loading={indexing}>Индексировать</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
