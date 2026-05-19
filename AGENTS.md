# AGENTS.md — контекст для ИИ-агентов и разработчиков

Этот файл описывает репозиторий **AssistantSoul**: назначение, структуру, соглашения и типичные команды. Его цель — дать модели и человеку общую картину без необходимости читать весь код до первого полезного изменения.

---

## 1. Что это за проект

**AssistantSoul** — платформа мультиагентного ИИ: конфигурируемые агенты, инструменты (tools), политики маршрутизации, бюджетирование LLM, история диалогов, RAG по базе знаний, метрики и распределённые трассировки.

Основная бизнес-логика живёт в **NestJS API** (`docker/api`). Поверх API — **Next.js** админка и публичный сайт с чатом (`docker/admin`, `docker/website`). Инфраструктура поднимается через **Docker Compose** из корня репозитория.

---

## 2. Карта репозитория

| Путь | Назначение |
|------|------------|
| `docker-compose.yml` | Оркестрация всех сервисов; `env_file` указывает на **корневой** `.env` |
| `.env.example` | Шаблон переменных окружения (копировать в `.env`) |
| `README.md` | Архитектура, модули, API reference, быстрый старт |
| `docker/api/` | **Исходный код NestJS** — единственное место для серверной логики платформы |
| `docker/admin/` | Next.js админ-панель (Gravity UI), порт хоста по умолчанию **3002** |
| `docker/website/` | Next.js лендинг + чат, порт хоста по умолчанию **3003** |
| `docker/mysql/`, `docker/redis/`, `docker/otel/`, `docker/prometheus/`, `docker/grafana/`, `docker/jaeger/` | Конфиги и **bind-mounted данные** (сами данные в git не коммитятся — см. корневой `.gitignore`) |
| `examples/agents/` | Примеры JSON-описаний агентов |
| `examples/tools/` | Примеры инструментов (в т.ч. delegation) |
| `examples/api-usage.http` | Примеры HTTP-запросов к API (REST Client) |
| `TESTING_BOT.md` | Вспомогательный материал для сценариев RAG-бота (тестовые Q&A), не часть runtime-кода |

**Важно:** в корне **нет** `package.json`. Зависимости и скрипты — в `docker/api/package.json`, `docker/admin/package.json`, `docker/website/package.json`. При работе через Docker для API/Next используются анонимные volume для `node_modules` и `.next`, чтобы не смешивать нативные бинарники хоста и контейнера.

---

## 3. Сервисы и URL (после `docker compose up`)

| Сервис | URL / порт по умолчанию |
|--------|-------------------------|
| API | `http://localhost:${API_PORT:-3000}/api/v1` |
| Swagger | `http://localhost:3000/api/docs` (только если `NODE_ENV !== production`) |
| Grafana | `http://localhost:3001` |
| Jaeger UI | `http://localhost:16686` |
| Prometheus | `http://localhost:9090` |
| Admin | `http://localhost:3002` (`NEXT_PUBLIC_API_URL` → API) |
| Website | `http://localhost:3003` |

Health API: `GET /api/v1/health` (используется healthcheck контейнера `api`).

---

## 4. Окружение и секреты

- Скопировать `.env.example` → `.env` в **корне** (рядом с `docker-compose.yml`). Compose читает его для `api`, `admin`, `website`.
- Для **локального** запуска API вне Docker с БД в Docker в README рекомендуется также `cp .env.example docker/api/.env` — `ConfigModule` в Nest ищет `.env.local` и `.env` относительно рабочей директории процесса.
- Не коммитить `.env`, ключи LLM, пароли БД. В git остаётся только `.env.example`.
- Ключевые группы переменных: порты, MySQL, Redis, провайдеры LLM (`OPENAI_*`, `ANTHROPIC_*`, `GOOGLE_AI_*`, `DEEPSEEK_*`, опционально `*_BASE_URL` для прокси), бюджеты по умолчанию, OTel, Grafana, JWT (заготовка под будущую аутентификацию).

Переменные для фронтов: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_DEFAULT_TENANT`, для сайта ещё `NEXT_PUBLIC_AGENT_SLUG` / `PUBLIC_AGENT_SLUG`.

---

## 5. NestJS API — архитектура и точки расширения

### 5.1 Точка входа и глобальное поведение

- `docker/api/src/main.ts`: после `import './otel.setup'` — bootstrap Nest, глобальный префикс `api`, URI-версионирование с версией по умолчанию **`v1`** → итоговый базовый путь **`/api/v1/...`**.
- Глобально: `ValidationPipe` (whitelist, forbidNonWhitelisted, transform), `HttpExceptionFilter`, `ResponseInterceptor`, CORS (в dev разрешён `*`), Swagger на `/api/docs` вне production, graceful shutdown, логгер Winston.

### 5.2 Порядок модулей в `app.module.ts`

Порядок **осознанный**: сначала конфиг и инфраструктура, затем домен.

1. `ConfigModule` (+ `appConfig`)
2. `WinstonModule`
3. `TypeOrmModule` (MySQL)
4. `BullModule` (Redis-очереди)
5. `CacheModule` (Redis cache, глобальный)
6. `EventEmitterModule`, `ScheduleModule`
7. Доменные модули: `ObservabilityModule`, `LlmModule`, `AgentsModule`, `ToolsModule`, `PolicyModule`, `BudgetModule`, `HistoryModule`, `RuntimeModule`, `DelegationModule`, `KnowledgeModule`, `HealthModule`

### 5.3 Доменные модули (куда смотреть при задаче)

| Модуль | Путь | Ответственность (кратко) |
|--------|------|---------------------------|
| Agents | `src/modules/agents/` | Определения агентов, CRUD, загрузка по slug |
| LLM | `src/modules/llm/` | Провайдеры OpenAI / Anthropic / Google / DeepSeek, fallback |
| Tools | `src/modules/tools/` | Реестр tools: local / http / mcp |
| Policy | `src/modules/policy/` | Правила выбора модели и инструментов из `routingPolicy` |
| Runtime | `src/modules/runtime/` | Оркестрация запуска: LLM ↔ tool calls (лимит итераций) |
| Delegation | `src/modules/delegation/` | Supervisor/worker, делегирование |
| Budget | `src/modules/budget/` | Резерв / commit / release, лимиты |
| History | `src/modules/history/` | Диалоги, сообщения, run steps |
| Knowledge | `src/modules/knowledge/` | RAG: источники, чанки, эмбеддинги |
| Observability | `src/modules/observability/` | Метрики, интеграция с OTel |
| Health | `src/modules/health/` | Health endpoint |

Общие куски: `src/common/` (config, decorators вроде tenant, filters, interceptors, entities base).

### 5.4 База данных

- TypeORM, миграции через `src/database/data-source.ts`.
- Скрипты в `docker/api/package.json`: `migration:run`, `migration:revert`, `migration:generate`.
- Типичный сценарий после поднятия MySQL: `docker compose exec api npm run migration:run` или из `docker/api` локально при доступной БД.

### 5.5 Мультитенантность в API

- Заголовок **`X-Tenant-Id`** — идентификация тенанта (см. Swagger security `tenant-id`).
- В примерах `examples/api-usage.http` используется `@tenantId = demo`; в `.env.example` по умолчанию `DEFAULT_TENANT=default`. При ручных запросах **значение заголовка должно соответствовать данным в БД** для вашего окружения.

---

## 6. Фронтенды

- **`docker/admin`**: внутренняя панель (агенты, диалоги, бюджет, знания и т.д.), общение с API через `NEXT_PUBLIC_API_URL`.
- **`docker/website`**: публичный UI; `NEXT_PUBLIC_AGENT_SLUG` задаёт агента для старта диалога.

Стек: Next.js, TypeScript. При изменениях соблюдать существующие паттерны (`src/lib/api.ts`, layout, провайдеры).

---

## 7. Команды, которые чаще всего нужны агенту

```bash
# Поднять всё
docker compose up -d

# Только инфраструктура + API без admin/website (см. комментарии в compose)
docker compose up -d mysql redis otel jaeger prometheus grafana api

# Миграции (API в Docker)
docker compose exec api npm run migration:run

# Линт / тесты API (из каталога docker/api)
cd docker/api && npm run lint && npm run test

# Сборка API
cd docker/api && npm run build
```

Для разработки API **на хосте** при БД в Docker: поднять `mysql` (и при необходимости `redis`), выставить в `.env` хосты `localhost`, установить зависимости в `docker/api`, `npm run start:dev`.

---

## 8. Соглашения по коду (для автоматических агентов)

1. **Минимальный дифф**: менять только то, что нужно для задачи; не «прибирать» несвязанные файлы.
2. **Следовать стилю файла**: именование, структура модулей Nest, DTO с class-validator, существующие паттерны сервисов и контроллеров.
3. **Миграции**: любое изменение схемы БД — через TypeORM migration, а не опора на `DB_SYNC=true` вне локальных экспериментов.
4. **Секреты**: не добавлять реальные ключи в примеры и тесты; использовать переменные окружения.
5. **Данные и логи**: не коммитить содержимое `docker/mysql/data`, `redis/data`, `prometheus/data`, `grafana/data`, `jaeger/data`, `docker/api/logs` (уже учтено в `.gitignore`).
6. **Документация**: не создавать лишние отчётные markdown-файлы, если явно не попросили; основной пользовательский док — `README.md`.
7. **Примеры**: новые сценарии API по возможности отражать в `examples/api-usage.http` или `examples/agents/`, если это часть контракта.

---

## 9. Наблюдаемость

- Метрики приложения доступны на маршруте вроде **`/api/v1/metrics`** (см. `ObservabilityModule` / `MetricsController` в актуальной версии кода).
- OpenTelemetry: `docker/api/src/otel.setup.ts`, экспорт в collector (`OTEL_EXPORTER_OTLP_ENDPOINT`).
- Дашборды Grafana лежат в **`docker/grafana/dashboards/`**, провижининг — в `docker/grafana/provisioning/` (в README в одном месте указан путь `monitoring/grafana/` — фактический путь в репозитории **`docker/grafana/`**).

---

## 10. Где искать ответы

1. **Обзор и API**: `README.md` (архитектура, таблица endpoints, бюджет, RAG, мультиагентность).
2. **Живой контракт**: Swagger `http://localhost:<port>/api/docs`.
3. **Примеры вызовов**: `examples/api-usage.http`.
4. **Конкретная фича**: модуль в `docker/api/src/modules/<name>/`.

---

## 11. Cursor и правила проекта

В репозитории может появиться каталог **`.cursor/rules/`** с файлами `.mdc` — дополнительные правила для ИИ (alwaysApply / globs). Этот `AGENTS.md` — стабильный входной контекст в корне; при противоречии **актуальный код и compose** важнее устаревшего текста в любом markdown.

---

*Версия файла согласована со структурой репозитория AssistantSoul (NestJS + Next.js + Compose + MySQL/Redis + OTel stack). При крупных архитектурных изменениях обновляйте этот файл вместе с кодом.*
