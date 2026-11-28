# ---- Stage 1: Build the SPA ----
FROM node:26.13-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/tsconfig/package.json ./packages/tsconfig/
COPY packages/oxlint-config/package.json ./packages/oxlint-config/
COPY packages/shared/package.json ./packages/shared/
COPY apps/web/package.json ./apps/web/
RUN npm ci --ignore-scripts
COPY packages/tsconfig ./packages/tsconfig
COPY apps/web ./apps/web
# The bundle calls the relative /api/v1 path, so there is no API URL or key to bake in.
RUN cd apps/web && npm run build

# ---- Stage 2: nginx serves dist/ and proxies /api to the API ----
FROM nginx:1.27-alpine AS runtime
# The image entrypoint renders /etc/nginx/templates/*.template with the container env at start.
ENV API_UPSTREAM=http://api:3001
COPY apps/web/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80
