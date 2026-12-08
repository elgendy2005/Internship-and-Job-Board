# syntax=docker/dockerfile:1.7
# NestJS API. Build from the repository root (it needs shared/ and the lockfile):
#   docker build -f api/Dockerfile -t ijb-api .
#   docker build -f api/Dockerfile --target tools -t ijb-tools .   # seed / import / bootstrap scripts

FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY api/package.json api/
COPY shared/package.json shared/
COPY web/package.json web/
COPY changelog/package.json changelog/
RUN npm ci

FROM deps AS builder
# api/tsconfig.json extends ../tsconfig.base.json; without it esbuild drops the shared compiler options.
COPY tsconfig.base.json ./
COPY shared shared
COPY api api
RUN npm run build -w @ijb/api

# Only the API's production dependencies (third-party packages stay external to the bundle).
FROM node:22-bookworm-slim AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY api/package.json api/
COPY shared/package.json shared/
COPY web/package.json web/
COPY changelog/package.json changelog/
RUN npm ci --omit=dev -w @ijb/api --include-workspace-root=false

# One-off operational scripts (changelog:import, seed:demo, bootstrap:owner) run with tsx.
FROM deps AS tools
COPY . .
ENTRYPOINT ["npm", "run"]
CMD ["changelog:import"]

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production API_PORT=4000 STORAGE_LOCAL_DIR=/data/storage CHANGELOG_PUBLIC_DIR=/app/changelog/public
RUN groupadd --system --gid 1001 nodejs && useradd --system --uid 1001 --gid nodejs api \
  && mkdir -p /data/storage && chown -R api:nodejs /data
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=builder /app/api/package.json ./api/package.json
COPY --from=builder /app/api/dist ./api/dist
# Committed journey screenshots are read by the download/ZIP endpoints.
COPY changelog/public ./changelog/public
USER api
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD node -e "fetch('http://127.0.0.1:4000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "--enable-source-maps", "api/dist/main.js"]
