# syntax=docker/dockerfile:1.7
# Next.js frontend (web). It holds no database or OAuth secrets; it calls the API.
# Build from the repository root:
#   docker build -f web/Dockerfile --build-arg API_INTERNAL_URL=http://api:4000 -t ijb-web .

FROM node:22-bookworm-slim AS deps
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
COPY api/package.json api/
COPY shared/package.json shared/
COPY web/package.json web/
COPY changelog/package.json changelog/
RUN npm ci

FROM deps AS builder
# The /api proxy target is baked into the build's routes manifest.
ARG API_INTERNAL_URL=http://api:4000
ENV API_INTERNAL_URL=${API_INTERNAL_URL}
# Every workspace tsconfig extends ../tsconfig.base.json (next build type-checks with it).
COPY tsconfig.base.json ./
COPY shared shared
COPY web web
RUN npm run build -w @ijb/web

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
RUN groupadd --system --gid 1001 nodejs && useradd --system --uid 1001 --gid nodejs nextjs
COPY --from=builder --chown=nextjs:nodejs /app/web/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/web/.next/static ./web/.next/static
USER nextjs
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD node -e "fetch('http://127.0.0.1:3000/login').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "web/server.js"]
