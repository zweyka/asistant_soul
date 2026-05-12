'use client';

import { useState, useCallback, useEffect } from 'react';
import {
  Text, Button, Label, Loader, Alert, Modal, TextInput, TextArea, Select,
} from '@gravity-ui/uikit';
import { knowledgeApi } from '@/lib/api';
import type { KnowledgeSource, KnowledgeChunk } from '@/types';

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
  const [loadingSources, setLoadingSources] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Create source modal
  const [createOpen, setCreateOpen] = useState(false);
  const [sourceForm, setSourceForm] = useState<SourceForm>(emptySourceForm());
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editSourceId, setEditSourceId] = useState('');
  const [editing, setEditing] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Index text modal
  const [indexOpen, setIndexOpen] = useState(false);
  const [indexSourceId, setIndexSourceId] = useState('');
  const [indexText, setIndexText] = useState('');
  const [indexing, setIndexing] = useState(false);
  const [indexError, setIndexError] = useState<string | null>(null);
  const [reindexSuggestOpen, setReindexSuggestOpen] = useState(false);
  const [reindexSource, setReindexSource] = useState<KnowledgeSource | null>(null);

  // Source content/chunks modal
  const [inspectOpen, setInspectOpen] = useState(false);
  const [inspectSource, setInspectSource] = useState<KnowledgeSource | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [chunks, setChunks] = useState<KnowledgeChunk[]>([]);
  const [fullContent, setFullContent] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<KnowledgeSource | null>(null);
  const [deleting, setDeleting] = useState(false);

  const clearSuccess = useCallback(() => {
    setTimeout(() => setSuccessMsg(null), 4000);
  }, []);

  const loadSources = useCallback(async () => {
    setLoadingSources(true);
    setError(null);
    try {
      const list = await knowledgeApi.listSources();
      setSources(list);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка загрузки источников');
    } finally {
      setLoadingSources(false);
    }
  }, []);

  useEffect(() => {
    loadSources();
  }, [loadSources]);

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

  const openEditSource = (src: KnowledgeSource) => {
    setEditSourceId(src.id);
    setSourceForm({
      name: src.name,
      description: src.description || '',
      sourceType: src.sourceType,
      chunkSize: String(src.indexingConfig?.chunkSize ?? 500),
      chunkOverlap: String(src.indexingConfig?.chunkOverlap ?? 50),
    });
    setEditError(null);
    setEditOpen(true);
  };

  const handleEditSource = async () => {
    if (!editSourceId || !sourceForm.name.trim()) {
      setEditError('Введите название источника');
      return;
    }
    const currentSource = sources.find((s) => s.id === editSourceId) ?? null;
    const prevChunkSize = Number(currentSource?.indexingConfig?.chunkSize ?? 500);
    const prevChunkOverlap = Number(currentSource?.indexingConfig?.chunkOverlap ?? 50);
    const nextChunkSize = parseInt(sourceForm.chunkSize, 10) || 500;
    const nextChunkOverlap = parseInt(sourceForm.chunkOverlap, 10) || 50;
    const chunkingChanged = prevChunkSize !== nextChunkSize || prevChunkOverlap !== nextChunkOverlap;

    setEditing(true);
    setEditError(null);
    try {
      const updated = await knowledgeApi.updateSource(editSourceId, {
        name: sourceForm.name.trim(),
        description: sourceForm.description || undefined,
        indexingConfig: {
          chunkSize: nextChunkSize,
          chunkOverlap: nextChunkOverlap,
        },
      });
      setSources((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setEditOpen(false);
      setSuccessMsg(`Источник «${updated.name}» обновлён`);
      if (chunkingChanged) {
        setReindexSource(updated);
        setReindexSuggestOpen(true);
      }
      clearSuccess();
    } catch (e) {
      setEditError(e instanceof Error ? e.message : 'Ошибка обновления');
    } finally {
      setEditing(false);
    }
  };

  const handleDeleteSource = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      await knowledgeApi.deleteSource(deleteTarget.id);
      setSources((prev) => prev.filter((s) => s.id !== deleteTarget.id));
      setSuccessMsg(`Источник «${deleteTarget.name}» удалён`);
      setDeleteTarget(null);
      clearSuccess();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка удаления');
    } finally {
      setDeleting(false);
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
      await loadSources();
      clearSuccess();
    } catch (e) {
      setIndexError(e instanceof Error ? e.message : 'Ошибка индексации');
    } finally {
      setIndexing(false);
    }
  };

  const sf = (k: keyof SourceForm) => (v: string) => setSourceForm((f) => ({ ...f, [k]: v }));

  const openInspect = async (src: KnowledgeSource) => {
    setInspectOpen(true);
    setInspectSource(src);
    setInspectLoading(true);
    setInspectError(null);
    setChunks([]);
    setFullContent('');
    try {
      const [chunksData, contentData] = await Promise.all([
        knowledgeApi.getSourceChunks(src.id, 100, 0),
        knowledgeApi.getSourceContent(src.id),
      ]);
      setChunks(chunksData);
      setFullContent(contentData.content || '');
    } catch (e) {
      setInspectError(e instanceof Error ? e.message : 'Ошибка загрузки контента');
    } finally {
      setInspectLoading(false);
    }
  };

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
      {loadingSources ? (
        <div className="centered"><Loader size="l" /></div>
      ) : sources.length === 0 ? (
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
                <Label theme={src.indexingStatus === 'indexed' ? 'success' : src.indexingStatus === 'failed' ? 'danger' : 'info'}>
                  {src.indexingStatus}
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
              <Button
                size="s"
                view="flat"
                style={{ marginTop: 10, marginLeft: 8 }}
                onClick={() => openInspect(src)}
              >
                Смотреть контент
              </Button>
              <Button
                size="s"
                view="outlined"
                style={{ marginTop: 10, marginLeft: 8 }}
                onClick={() => openEditSource(src)}
              >
                Изменить
              </Button>
              <Button
                size="s"
                view="outlined-danger"
                style={{ marginTop: 10, marginLeft: 8 }}
                onClick={() => setDeleteTarget(src)}
              >
                Удалить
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

      {/* Edit source modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)}>
        <div className="modal-content">
          <div className="modal-title">
            <Text variant="subheader-3">Редактировать источник знаний</Text>
          </div>
          {editError && <Alert theme="danger" message={editError} />}
          <div className="form-grid">
            <div className="form-field form-field--full">
              <label>Название *</label>
              <TextInput value={sourceForm.name} onUpdate={sf('name')} />
            </div>
            <div className="form-field form-field--full">
              <label>Описание</label>
              <TextInput value={sourceForm.description} onUpdate={sf('description')} />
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
            <Button view="outlined" onClick={() => setEditOpen(false)} disabled={editing}>Отмена</Button>
            <Button view="action" onClick={handleEditSource} loading={editing}>Сохранить</Button>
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

      {/* Inspect source modal */}
      <Modal open={inspectOpen} onClose={() => setInspectOpen(false)}>
        <div className="modal-content" style={{ minWidth: 900 }}>
          <div className="modal-title">
            <Text variant="subheader-3">Контент источника: {inspectSource?.name ?? '—'}</Text>
          </div>
          {inspectError && <Alert theme="danger" message={inspectError} />}
          {inspectLoading ? (
            <div className="centered"><Loader size="m" /></div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              <div>
                <Text variant="body-2" style={{ marginBottom: 8 }}>Полный контент</Text>
                <TextArea value={fullContent} onUpdate={() => {}} rows={18} disabled />
              </div>
              <div>
                <Text variant="body-2" style={{ marginBottom: 8 }}>Чанки ({chunks.length})</Text>
                <div style={{ maxHeight: 430, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {chunks.map((chunk) => (
                    <div key={chunk.id} style={{ border: '1px solid var(--g-color-line-generic)', borderRadius: 8, padding: 8 }}>
                      <Text variant="caption-2" color="secondary">#{chunk.chunkIndex} • tokens: {chunk.tokenCount ?? '—'}</Text>
                      <Text style={{ whiteSpace: 'pre-wrap' }}>{chunk.content}</Text>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
          <div className="form-actions">
            <Button view="action" onClick={() => setInspectOpen(false)}>Закрыть</Button>
          </div>
        </div>
      </Modal>

      {/* Reindex suggestion modal */}
      <Modal open={reindexSuggestOpen} onClose={() => setReindexSuggestOpen(false)}>
        <div className="modal-content" style={{ minWidth: 460 }}>
          <Text variant="subheader-3">Переиндексация рекомендована</Text>
          <Text color="secondary" style={{ marginTop: 8 }}>
            Вы изменили параметры чанкинга для источника <strong>{reindexSource?.name}</strong>.
            Чтобы изменения вступили в силу, нужно переиндексировать текст.
          </Text>
          <div className="form-actions">
            <Button view="outlined" onClick={() => setReindexSuggestOpen(false)}>
              Позже
            </Button>
            <Button
              view="action"
              onClick={() => {
                if (reindexSource) {
                  setIndexSourceId(reindexSource.id);
                  setIndexOpen(true);
                }
                setReindexSuggestOpen(false);
              }}
            >
              Переиндексировать сейчас
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete confirmation modal */}
      <Modal open={!!deleteTarget} onClose={() => setDeleteTarget(null)}>
        <div className="modal-content" style={{ minWidth: 420 }}>
          <Text variant="subheader-3">Удалить источник?</Text>
          <Text color="secondary" style={{ marginTop: 8 }}>
            Вы уверены, что хотите удалить источник <strong>{deleteTarget?.name}</strong>?
          </Text>
          <div className="form-actions">
            <Button view="outlined" onClick={() => setDeleteTarget(null)} disabled={deleting}>Отмена</Button>
            <Button view="outlined-danger" onClick={handleDeleteSource} loading={deleting}>Удалить</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
