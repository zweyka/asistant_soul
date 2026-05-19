# AssistantSoul — Платформа мультиагентного ИИ

Платформа для создания и оркестрации AI-агентов с тонкой настройкой, управлением инструментами, бюджетом, базой знаний и полной наблюдаемостью.

---

## Содержание

- [Архитектура](#архитектура)
- [Быстрый старт](#быстрый-старт)
- [Модули](#модули)
- [Конфигурация агентов](#конфигурация-агентов)
- [Инструменты (Tools)](#инструменты-tools)
- [Мультиагентность](#мультиагентность-supervisorworker)
- [Бюджет](#бюджетирование)
- [Observability](#observability)
- [API Reference](#api-reference)

---

## Архитектура

```
┌────────────────────────────────────────────────────────────────┐
│                       NestJS API (port 3000)                   │
│                                                                │
│  AgentsModule → RuntimeModule → DelegationModule              │
│       ↕              ↕               ↕                         │
│  ToolsModule   BudgetModule    HistoryModule                   │
│       ↕              ↕               ↕                         │
│  PolicyModule   LlmModule     KnowledgeModule                 │
│                    ↕                                           │
│              ObservabilityModule                               │
└────────────────────────────────────────────────────────────────┘
        ↕              ↕             ↕             ↕
      MySQL          Redis         OTel          Jaeger
        ↕                            ↕
    TypeORM                      Prometheus → Grafana
```

### Поток выполнения запроса

```
User → RuntimeController.run()
  → AgentsService.findBySlug()          [загрузка агента]
  → BudgetService.checkBudget()          [проверка бюджета]
  → PolicyService.evaluate()             [выбор модели/tools]
  → HistoryService.getLlmContext()       [история диалога]
  → KnowledgeService.retrieve()          [RAG поиск]
  → LlmService.generate()               [вызов LLM]
  → ToolsService.execute() × N          [tool calling цикл]
  → BudgetService.commit()              [фиксация расхода]
  → HistoryService.addMessage()         [сохранение ответа]
  → ObservabilityService.record*()      [метрики]
```

---

## Структура проекта

```
/                               ← корень репозитория
├── .env.example                ← шаблон переменных (для docker-compose)
├── .gitignore
├── docker-compose.yml
├── README.md
├── examples/                   ← примеры конфигов агентов и API запросов
│
└── docker/                     ← все сервисы в одном месте
    │
    ├── api/                    ← NestJS API (весь код здесь)
    │   ├── Dockerfile          ← build context = docker/api/
    │   ├── .env.example        ← шаблон для локального запуска
    │   ├── package.json
    │   ├── tsconfig.json
    │   ├── nest-cli.json
    │   ├── src/                ← исходный код
    │   │   ├── main.ts
    │   │   ├── app.module.ts
    │   │   ├── modules/        ← agents, llm, tools, runtime, ...
    │   │   └── database/       ← migrations, config
    │   └── logs/               ← логи API (*.log в git не попадают)
    │
    ├── mysql/
    │   ├── conf/my.cnf         ← конфиг MySQL
    │   ├── init.sql            ← инициализация БД
    │   └── data/               ← данные MySQL (в git не попадают)
    │
    ├── redis/
    │   ├── redis.conf          ← конфиг Redis
    │   └── data/               ← AOF + RDB файлы (в git не попадают)
    │
    ├── otel/
    │   └── otel-config.yaml   ← конфиг OTel Collector
    │
    ├── prometheus/
    │   ├── prometheus.yml      ← scrape targets
    │   └── data/               ← TSDB данные (в git не попадают)
    │
    ├── grafana/
    │   ├── provisioning/       ← datasources + dashboards (авто-загрузка)
    │   ├── dashboards/         ← JSON дашборды
    │   └── data/               ← grafana.db (в git не попадают)
    │
    └── jaeger/
        └── data/               ← BadgerDB трассы (в git не попадают)
```

**Перенос на другой сервер:** достаточно скопировать весь каталог проекта — данные всех сервисов идут вместе. Через `rsync -av --exclude='*/node_modules' . user@server:/path/`

## Быстрый старт

### 1. Клонируем и настраиваем

```bash
git clone <repo>
cd AsistantSoul

cp .env.example .env
# Заполните .env своими API ключами LLM провайдеров
```

### 2. Устанавливаем зависимости

```bash
npm install
```

### 3. Запускаем инфраструктуру

```bash
docker compose up -d mysql redis otel jaeger prometheus grafana
```

### 4. Запускаем миграции

```bash
# Вариант A: API запущен в Docker (основной способ)
docker compose exec api npm run migration:run

# Вариант B: локальный запуск (API вне Docker, БД в Docker)
cd docker/api
npm run migration:run
```

### 5. Запускаем API

```bash
# Вариант A: только инфраструктура в Docker, API локально (hot reload)
docker compose up -d mysql redis otel jaeger prometheus grafana
cp .env.example docker/api/.env   # одни настройки для всего
cd docker/api && npm install && npm run start:dev

# Вариант B: всё в Docker (API + инфраструктура)
docker compose up -d
```

### 6. Готово!

| Сервис | URL |
|--------|-----|
| API | http://localhost:3000/api/v1 |
| Swagger UI | http://localhost:3000/api/docs |
| Grafana | http://localhost:3001 (admin/admin) |
| Jaeger | http://localhost:16686 |
| Prometheus | http://localhost:9090 |

---

## Модули

### AgentsModule
**Путь:** `src/modules/agents/`

Управление конфигурациями агентов (`AgentDefinition`). Каждый агент — это версионируемый "пакет" с:
- `identity` — персонаж, стиль общения, system prompt
- `modelPolicy` — предпочтения LLM, fallback цепочка
- `routingPolicy` — правила выбора инструментов
- `collaborationPolicy` — роль (supervisor/worker), права делегирования
- `memoryPolicy` — размер контекстного окна, долгосрочная память

### LlmModule
**Путь:** `src/modules/llm/`

Единый интерфейс к LLM провайдерам:
- **OpenAI**: GPT-4o, GPT-4o-mini, o3-mini и другие `gpt-*`
- **Anthropic**: Claude 3.5 Sonnet/Haiku, Claude 3 Opus
- **Google**: Gemini 1.5 Pro/Flash, Gemini 2.0 Flash
- **DeepSeek**: deepseek-chat, deepseek-reasoner (`deepseek-*`)

Автоматический fallback: если основная модель недоступна → следующая из списка.

### ToolsModule
**Путь:** `src/modules/tools/`

Реестр инструментов. Три типа исполнителей:
- `local` — зарегистрированный NestJS обработчик
- `http` — HTTP запрос к внешнему API
- `mcp` — MCP-совместимый сервер

Регистрация локального инструмента:
```typescript
toolsService.registerLocalExecutor('my_tool', async (input, ctx) => {
  // input уже провалидирован по JSON Schema
  return { result: 'data' };
});
```

### PolicyModule
**Путь:** `src/modules/policy/`

Rules engine для выбора модели и инструментов. Правила задаются в `routingPolicy` агента:
```json
{
  "rules": [
    {
      "name": "use_cheap_model_on_low_budget",
      "priority": 100,
      "condition": { "budgetRemainingUsd": { "lt": 0.10 } },
      "action": { "overrideModel": "gpt-4o-mini" }
    }
  ]
}
```

### RuntimeModule
**Путь:** `src/modules/runtime/`

Оркестратор. Запускает агента, управляет циклом LLM → tool calls → LLM.
Предохранитель: максимум 10 итераций tool-calling в одном запуске.

### DelegationModule
**Путь:** `src/modules/delegation/`

Мультиагентная оркестрация. Менеджер делегирует через delegation tools:
- `delegate_to_agent` — поставить задачу воркеру
- `request_revision` — запросить доработку

### BudgetModule
**Путь:** `src/modules/budget/`

Двухфазный учёт расходов:
1. `reserve()` — предрезервировать перед вызовом LLM
2. `commit()` — зафиксировать фактический расход
3. `release()` — освободить неизрасходованный резерв

Лимиты: `daily` / `monthly` / `per-request` для tenant, agent, user.

### HistoryModule
**Путь:** `src/modules/history/`

Полная история: диалоги, сообщения (включая внутренние между агентами), запуски, пошаговые трассы.

### KnowledgeModule
**Путь:** `src/modules/knowledge/`

RAG (Retrieval Augmented Generation):
- Индексация текстов через OpenAI text-embedding-3-small
- Косинусное сходство в памяти (для MySQL)
- Для production рекомендуем Qdrant/Pinecone

### ObservabilityModule
**Путь:** `src/modules/observability/`

- Prometheus метрики на `/api/v1/metrics`
- OpenTelemetry трейсы → Jaeger
- Структурированные логи через Winston

---

## Конфигурация агентов

Агенты описываются через API (`POST /api/v1/agents`) или JSON файлы в `examples/agents/`.

Пример минимального агента:
```json
{
  "slug": "my-agent",
  "name": "Мой агент",
  "identity": {
    "systemPrompt": "Ты — полезный ассистент.",
    "communicationStyle": "friendly",
    "language": "ru"
  },
  "modelPolicy": {
    "preferredModel": "gpt-4o-mini",
    "fallbackModels": ["gemini-1.5-flash"],
    "maxTokens": 2000
  }
}
```

---

## Инструменты (Tools)

Инструменты регистрируются через `POST /api/v1/tools`. Пример:
```json
{
  "name": "get_weather",
  "displayName": "Погода",
  "description": "Получить текущую погоду в городе",
  "executorType": "http",
  "executorConfig": {
    "url": "https://api.weather.com/current",
    "method": "GET"
  },
  "inputSchema": {
    "type": "object",
    "required": ["city"],
    "properties": {
      "city": { "type": "string" }
    }
  },
  "outputSchema": {
    "type": "object",
    "properties": {
      "temperature": { "type": "number" },
      "description": { "type": "string" }
    }
  }
}
```

---

## Мультиагентность (Supervisor/Worker)

1. Создайте supervisor агента с `collaborationPolicy.role = "supervisor"`
2. Создайте worker агентов
3. Добавьте delegation tools (`delegate_to_agent`, `request_revision`) в toolIds менеджера
4. В `canDelegateTo` укажите slugs воркеров

Внутренняя коммуникация сохраняется с `visibility=internal` и видна в `/conversations/:id/messages?includeInternal=true`.

---

## Бюджетирование

Автоматически контролируется на каждом LLM вызове:

| Лимит | Scope | Поведение при превышении |
|-------|-------|--------------------------|
| `hard_limit` | tenant/agent | Блокировка запроса |
| `soft_limit` | tenant/agent | Деградация к дешёвой модели |

Настройка через переменные:
```
DEFAULT_DAILY_BUDGET_USD=10.00
DEFAULT_MONTHLY_BUDGET_USD=100.00
DEFAULT_PER_REQUEST_BUDGET_USD=0.50
```

---

## Observability

### Grafana дашборды

Автоматически загружаются из `monitoring/grafana/dashboards/`. Включают:
- Запуски агентов: успешные / с ошибками
- Расходы LLM по моделям
- Время ответа (p50/p95/p99)
- Вызовы инструментов
- Делегирования между агентами
- Блокировки по бюджету

### Трейсы в Jaeger

Каждый `agent.run` = root span. Вложенные спаны:
- `llm_call` → модель, токены, стоимость
- `tool_call` → инструмент, latency
- `delegation` → supervisor → worker

### Ключевые Prometheus метрики

| Метрика | Описание |
|---------|----------|
| `agent_run_total{agent,status}` | Запуски агентов |
| `llm_cost_usd_total{tenant,agent,model}` | Расходы USD |
| `llm_tokens_total{direction,model}` | Токены |
| `tool_call_total{tool,status}` | Вызовы инструментов |
| `budget_blocked_total{scope_type}` | Блокировки |
| `delegation_total{supervisor,worker}` | Делегирования |

---

## API Reference

Полная документация: http://localhost:3000/api/docs (Swagger UI)

### Основные endpoints

| Method | Path | Описание |
|--------|------|----------|
| `POST` | `/agents` | Создать агента |
| `GET` | `/agents` | Список агентов |
| `POST` | `/tools` | Создать инструмент |
| `POST` | `/runtime/start` | Начать диалог |
| `POST` | `/runtime/conversations/:id/messages` | Отправить сообщение |
| `GET` | `/conversations` | История диалогов |
| `GET` | `/conversations/:id/messages` | Сообщения диалога |
| `GET` | `/budget/usage` | Расход бюджета |
| `POST` | `/knowledge/sources` | Создать источник знаний |
| `GET` | `/health` | Health check |
| `GET` | `/metrics` | Prometheus метрики |

Примеры запросов: `examples/api-usage.http`
