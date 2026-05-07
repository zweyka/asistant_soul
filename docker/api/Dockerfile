# ===========================================================
# AssistantSoul API — Multi-stage Dockerfile
#
# Build context: docker/api/  (задаётся в docker-compose.yml)
# Все пути внутри — относительно docker/api/
#
# Stages:
#   dependencies — npm install --legacy-peer-deps (кеширование слоя зависимостей)
#   development  — hot reload (npm run start:dev)
#   build        — TypeScript → JS
#   production   — минимальный runtime образ
# ===========================================================

# ---- Stage 1: Dependencies ----
FROM node:20-alpine AS dependencies
WORKDIR /app
# Копируем только package файлы — слой кешируется пока они не изменятся
COPY package*.json ./
# Production deps — для финального образа
# --omit=dev вместо устаревшего --only=production
# --legacy-peer-deps нужен из-за конфликтов peer deps (ajv, otel)
RUN npm install --omit=dev --legacy-peer-deps && cp -R node_modules /app/prod_node_modules
# Все deps (включая dev) — для сборки и dev режима
RUN npm install --legacy-peer-deps

# ---- Stage 2: Development (hot reload) ----
FROM node:20-alpine AS development
WORKDIR /app
COPY --from=dependencies /app/node_modules ./node_modules
COPY . .
# logs/ монтируется из хоста через volume в docker-compose.yml
# (./docker/api включает ./docker/api/logs как /app/logs)
RUN mkdir -p logs
EXPOSE 3000
CMD ["npm", "run", "start:dev"]

# ---- Stage 3: Build (TypeScript → JS) ----
FROM node:20-alpine AS build
WORKDIR /app
# Переиспользуем уже установленные зависимости из stage dependencies
COPY --from=dependencies /app/node_modules ./node_modules
COPY . .
RUN npm run build

# ---- Stage 4: Production ----
FROM node:20-alpine AS production
WORKDIR /app
ENV NODE_ENV=production

COPY --from=dependencies /app/prod_node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package*.json ./

# logs/ монтируется снаружи: ./docker/api/logs:/app/logs
RUN mkdir -p logs && chown -R node:node /app
USER node

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD wget -qO- http://localhost:3000/api/v1/health || exit 1

CMD ["node", "dist/main"]
