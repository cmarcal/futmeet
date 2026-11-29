# ---- Stage 1: Install all workspace dependencies ----
FROM node:26.13-alpine AS deps
WORKDIR /app
# Copy workspace manifests first (layer cache: only reinstall when lockfile changes)
COPY package.json package-lock.json ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/tsconfig/package.json ./packages/tsconfig/
COPY packages/oxlint-config/package.json ./packages/oxlint-config/
COPY apps/api/package.json ./apps/api/
RUN npm ci --ignore-scripts && mkdir -p apps/api/node_modules

# ---- Stage 1b: Production-only dependencies for the runtime image ----
FROM node:26.13-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/tsconfig/package.json ./packages/tsconfig/
COPY packages/oxlint-config/package.json ./packages/oxlint-config/
COPY apps/api/package.json ./apps/api/
# --omit=dev drops vitest, tsx, typescript, oxlint; the @futmeet/shared workspace symlink is kept
RUN npm ci --omit=dev --ignore-scripts && mkdir -p apps/api/node_modules

# ---- Stage 2: Build shared + API ----
FROM node:26.13-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/api/node_modules ./apps/api/node_modules
# Copy shared package (source + tsconfig)
COPY packages/shared ./packages/shared
COPY packages/tsconfig ./packages/tsconfig
# Copy API source
COPY apps/api ./apps/api
# Build shared first so @futmeet/shared resolves to JS at API build time
RUN cd packages/shared && npm run build
# Build API
RUN cd apps/api && npm run build

# ---- Stage 3: Migration runner (keeps tsx + full source) ----
FROM node:26.13-alpine AS migrate
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/api/node_modules ./apps/api/node_modules
COPY packages/shared ./packages/shared
COPY packages/tsconfig ./packages/tsconfig
COPY apps/api ./apps/api
WORKDIR /app/apps/api
# Same user and /data as the runtime stage, so the SQLite file the migration creates stays writable for the API
RUN addgroup -S appgroup && adduser -S appuser -G appgroup && mkdir /data && chown appuser:appgroup /data
ENV SQLITE_PATH=/data/futmeet.sqlite
USER appuser
CMD ["node", "--import", "tsx/esm", "src/migrate.ts"]

# ---- Stage 4: Lean production runtime ----
FROM node:26.13-alpine AS runtime
WORKDIR /app
# node_modules (prod only) contains @futmeet/shared symlink → /app/packages/shared
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=prod-deps /app/apps/api/node_modules ./apps/api/node_modules
# Make symlink target available: package.json (exports map) + compiled dist
COPY --from=build /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=build /app/packages/shared/dist ./packages/shared/dist
# Compiled API and the SQL files the Node entry applies on start (dist/ looks for ../migrations)
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/api/migrations ./apps/api/migrations
WORKDIR /app/apps/api
RUN addgroup -S appgroup && adduser -S appuser -G appgroup && mkdir /data && chown appuser:appgroup /data
ENV SQLITE_PATH=/data/futmeet.sqlite
USER appuser
EXPOSE 3001
# Readiness: /ready runs SELECT 1 and returns 503 when the SQLite file is unreachable (keyless, like /health)
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3001)+'/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/server.js"]
