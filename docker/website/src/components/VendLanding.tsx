'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sendChatMessage, startChat } from '@/lib/api';
import { buildPopularTagLabels } from '@/data/questionsDB';
import { clearWebChat, loadWebChat, saveWebChat } from '@/lib/chatStorage';

type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  error?: boolean;
  streaming?: boolean;
};

function getOrCreateUserId(): string {
  if (typeof window === 'undefined') return 'anonymous';
  try {
    let id = localStorage.getItem('vendai_user_id');
    if (!id) {
      id =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? `web_${crypto.randomUUID()}`
          : `web_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      localStorage.setItem('vendai_user_id', id);
    }
    return id;
  } catch {
    return `web_${Date.now()}`;
  }
}

function uid() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`;
}

export function VendLanding() {
  const [input, setInput] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [formStatus, setFormStatus] = useState<React.ReactNode>(null);
  const [hasHydrated, setHasHydrated] = useState(false);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const streamTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const popularTags = useMemo(() => buildPopularTagLabels(), []);

  const agentSlug = process.env.NEXT_PUBLIC_AGENT_SLUG || 'manager-agent';

  const cancelStream = useCallback(() => {
    if (streamTimerRef.current !== null) {
      clearInterval(streamTimerRef.current);
      streamTimerRef.current = null;
    }
  }, []);

  const streamReply = useCallback(
    (assistantId: string, fullText: string) => {
      return new Promise<void>((resolve) => {
        cancelStream();
        const n = fullText.length;
        if (n === 0) {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: '', streaming: false } : m)),
          );
          resolve();
          return;
        }
        const durationMs = Math.min(14000, Math.max(450, n * 14));
        const intervalMs = 20;
        const steps = Math.max(1, Math.ceil(durationMs / intervalMs));
        let step = 0;
        streamTimerRef.current = setInterval(() => {
          step += 1;
          const pos = Math.min(n, Math.ceil((step / steps) * n));
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, content: fullText.slice(0, pos), streaming: pos < n }
                : m,
            ),
          );
          if (pos >= n) {
            cancelStream();
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, streaming: false } : m)),
            );
            resolve();
          }
        }, intervalMs);
      });
    },
    [cancelStream],
  );

  useEffect(() => {
    const saved = loadWebChat(agentSlug);
    if (saved?.messages?.length) {
      setConversationId(saved.conversationId);
      setMessages(saved.messages.map((m) => ({ ...m, streaming: false })));
    }
    setHasHydrated(true);
  }, [agentSlug]);

  useEffect(() => {
    return () => cancelStream();
  }, [cancelStream]);

  useEffect(() => {
    if (!hasHydrated) return;
    if (messages.some((m) => m.streaming)) return;
    if (!conversationId && messages.length === 0) {
      clearWebChat();
      return;
    }
    saveWebChat({
      version: 1,
      agentSlug,
      conversationId,
      messages: messages.map(({ streaming: _s, ...rest }) => rest),
    });
  }, [hasHydrated, conversationId, messages, agentSlug]);

  useEffect(() => {
    chatScrollRef.current?.scrollTo({ top: chatScrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, loading]);

  const appendMessages = useCallback((next: ChatMessage[]) => {
    setMessages((prev) => [...prev, ...next]);
  }, []);

  const submitMessage = useCallback(
    async (raw: string, clearField: 'hero' | 'chat' | 'none') => {
      const text = raw.trim();
      if (!text || loading) return;

      cancelStream();
      const userMsg: ChatMessage = { id: uid(), role: 'user', content: text };
      appendMessages([userMsg]);
      if (clearField === 'hero') setInput('');
      if (clearField === 'chat') setChatInput('');
      setLoading(true);

      try {
        let reply = '';
        if (!conversationId) {
          const userId = getOrCreateUserId();
          const res = await startChat(agentSlug, text, userId);
          setConversationId(res.conversationId);
          reply = res.reply ?? '';
        } else {
          const res = await sendChatMessage(conversationId, text);
          reply = res.reply ?? '';
        }
        const assistantId = uid();
        appendMessages([{ id: assistantId, role: 'assistant', content: '', streaming: true }]);
        await streamReply(assistantId, reply);
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Ошибка запроса';
        appendMessages([{ id: uid(), role: 'assistant', content: msg, error: true }]);
      } finally {
        setLoading(false);
      }
    },
    [agentSlug, appendMessages, cancelStream, conversationId, loading, streamReply],
  );

  const onSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitMessage(input, 'hero');
  };

  const onChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitMessage(chatInput, 'chat');
  };

  const scrollToCallback = () => {
    document.getElementById('callbackFormSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const resetChat = () => {
    cancelStream();
    setConversationId(null);
    setMessages([]);
    setChatInput('');
    clearWebChat();
  };

  const showChatPanel = hasHydrated && (messages.length > 0 || loading);

  const onContactSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const name = String(fd.get('name') ?? '').trim();
    const phone = String(fd.get('phone') ?? '').trim();
    const message = String(fd.get('message') ?? '').trim();
    if (!name || !phone || !message) {
      setFormStatus(<span style={{ color: '#B91C1C' }}>❌ Заполните все поля для отправки заявки.</span>);
      return;
    }
    setFormStatus(
      <span style={{ color: '#1D4ED8' }}>
        ✓ Заявка принята! Инженер свяжется с вами в ближайшие 15 минут.
      </span>,
    );
    e.currentTarget.reset();
    window.setTimeout(() => setFormStatus(null), 6000);
  };

  return (
    <>
      <header className="site-header">
        <div className="container header-inner">
          <div className="logo">
            <h1>VendAI</h1>
            <p>техническая поддержка 24/7</p>
          </div>
          <button type="button" className="btn-contact" onClick={scrollToCallback}>
            <i className="fas fa-headset" aria-hidden />
            Связаться
          </button>
        </div>
      </header>

      <main>
        <div className="hero">
          <div className="container">
            <div className="hero-title">Ваш вендинговый аппарат не работает? Мы рядом.</div>
            <div className="hero-sub">
              Введите код ошибки или опишите неисправность — получите точное решение от сертифицированного инженера.
            </div>
            <form className="search-container" onSubmit={onSearchSubmit}>
              <i className="fas fa-microchip search-icon" aria-hidden />
              <input
                type="text"
                id="searchInput"
                name="search"
                autoComplete="off"
                placeholder="Поиск: «ошибка E4», «не принимает купюры», «холодильник не морозит»..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={loading}
              />
              <button type="submit" id="searchBtn" disabled={loading || !input.trim()}>
                <i className="fas fa-wrench" aria-hidden />
                Диагностика
              </button>
            </form>
          </div>
        </div>

        {showChatPanel && (
          <div className="container chat-panel-section">
            <div className="chat-panel">
              <div className="chat-panel-header">
                <div className="chat-panel-title">
                  <i className="fas fa-comments" aria-hidden />
                  Диалог с поддержкой
                </div>
                <button type="button" className="chat-panel-reset" onClick={resetChat} disabled={loading}>
                  Новый диалог
                </button>
              </div>
              <div className="chat-messages" ref={chatScrollRef}>
                {messages.map((m) =>
                  m.role === 'user' ? (
                    <div key={m.id} className="chat-msg chat-msg-user">
                      {m.content}
                    </div>
                  ) : (
                    <div
                      key={m.id}
                      className={`chat-msg chat-msg-assistant ${m.error ? 'chat-msg-error' : ''}`}
                    >
                      {m.content}
                      {m.streaming ? <span className="chat-cursor" aria-hidden /> : null}
                      {!m.streaming && !m.error ? (
                        <div className="chat-msg-meta">
                          <i className="far fa-clock" aria-hidden /> VendAI · техинструкция
                        </div>
                      ) : null}
                    </div>
                  ),
                )}
              </div>
              <form className="chat-compose" onSubmit={onChatSubmit}>
                <input
                  type="text"
                  name="chatFollowUp"
                  autoComplete="off"
                  placeholder="Уточнение или следующий вопрос…"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  disabled={loading}
                />
                <button type="submit" disabled={loading || !chatInput.trim()}>
                  <i className="fas fa-paper-plane" aria-hidden />
                  Отправить
                </button>
              </form>
            </div>
          </div>
        )}

        <div className="container popular-section">
          <div className="section-caption">⚡ частые неисправности ⚡</div>
          <div className="popular-tags" id="popularTagsContainer">
            {popularTags.map((tag) => (
              <button
                key={tag}
                type="button"
                className="tag"
                disabled={loading}
                onClick={() => {
                  setInput(tag);
                  void submitMessage(tag, 'hero');
                }}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>

        <div className="container answers-grid" id="answersContainer">
          <div className="result-message">
            🔧 Введите симптом или код ошибки выше — откроется чат с инструкцией по ремонту 🔧
          </div>
        </div>

        <div className="container">
          <div className="engineer-section">
            <div className="engineer-info">
              <h3>VendAI</h3>
              <div className="exp-years">
                <i className="fas fa-certificate" aria-hidden /> Ведущий платформа для решения проблем
              </div>
              <p>
                Специализируюсь на ремонте торговых автоматов Unicum, Jofemar, Azkoyen и кофейных станций
              </p>
            </div>
          </div>
        </div>

        <div className="container" id="callbackFormSection">
          <div className="callback-section">
            <div className="form-inner">
              <h3>
                <i className="fas fa-tools" aria-hidden /> Срочный вызов инженера
              </h3>
              <p>Опишите поломку и модель аппарата. Мы перезвоним в течение 15 минут. Работаем без выходных.</p>
              <form id="contactForm" onSubmit={onContactSubmit}>
                <div className="form-group">
                  <input type="text" id="nameInput" name="name" placeholder="Ваше имя / Компания" required />
                  <input type="tel" id="phoneInput" name="phone" placeholder="Телефон для связи" required />
                </div>
                <div className="form-group">
                  <textarea
                    rows={3}
                    id="messageInput"
                    name="message"
                    placeholder="Модель аппарата и описание неисправности ..."
                    required
                  />
                </div>
                <button type="submit" className="btn-submit">
                  <i className="fas fa-paper-plane" aria-hidden />
                  Отправить заявку
                </button>
                <div className="form-message" id="formStatus">
                  {formStatus}
                </div>
              </form>
              <p className="form-legal">
                Нажимая «Отправить», вы соглашаетесь на обработку данных. Аварийные заявки обрабатываются немедленно.
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className="footer">
        <div className="container">
          <p>
            © VendAI — интеллектуальная поддержка вендинговых сетей. При критических авариях электропитания обесточьте
            автомат.
          </p>
          <p>
            <i className="fas fa-bolt" aria-hidden /> Точная диагностика — быстрый ремонт
          </p>
        </div>
      </footer>
    </>
  );
}
