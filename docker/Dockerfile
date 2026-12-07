# syntax=docker/dockerfile:1.7
# One Dockerfile, three targets: web, changelog, tools (scripts: seed, import, bootstrap).
#   docker build -f docker/Dockerfile --target web -t ijb-web .
#   docker build -f docker/Dockerfile --target changelog -t ijb-changelog .

FROM node:22-bookworm-slim AS deps
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY apps/changelog/package.json apps/changelog/
COPY packages/core/package.json packages/core/
COPY packages/db/package.json packages/db/
COPY packages/services/package.json packages/services/
COPY packages/storage/package.json packages/storage/
RUN npm ci

FROM deps AS builder
COPY . .
# Builds need no secrets: runtime configuration is validated when each server starts.
RUN npm run build -w @ijb/web && npm run build -w @ijb/changelog

# --- Tools image: run one-off scripts (changelog:import, seed:demo, bootstrap:owner) -------
FROM deps AS tools
COPY . .
ENTRYPOINT ["npm", "run"]
CMD ["changelog:import"]

# --- Runtime images ----------------------------------------------------------------------
FROM node:22-bookworm-slim AS runtime-base
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0
RUN groupadd --system --gid 1001 nodejs && useradd --system --uid 1001 --gid nodejs nextjs \
  && mkdir -p /data/storage && chown -R nextjs:nodejs /data

FROM runtime-base AS web
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static
USER nextjs
ENV PORT=3000 STORAGE_LOCAL_DIR=/data/storage
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD node -e "fetch('http://127.0.0.1:3000/login').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/web/server.js"]

FROM runtime-base AS changelog
COPY --from=builder --chown=nextjs:nodejs /app/apps/changelog/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/changelog/.next/static ./apps/changelog/.next/static
COPY --from=builder --chown=nextjs:nodejs /app/apps/changelog/public ./apps/changelog/public
USER nextjs
ENV PORT=3001 STORAGE_LOCAL_DIR=/data/storage CHANGELOG_PUBLIC_DIR=/app/apps/changelog/public
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD node -e "fetch('http://127.0.0.1:3001/updates').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/changelog/server.js"]
