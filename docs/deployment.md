# Deployment

The target is **Docker Compose on a VPS** with four services:

| Service | Image | Published port | Notes |
|---|---|---|---|
| `mongo` | `mongo:8` | none | data in the `mongo-data` volume |
| `api` | `api/Dockerfile` (NestJS bundle) | **none** (internal `4000`) | the only service with secrets; uploads in the `media` volume |
| `web` | `web/Dockerfile` (Next.js standalone) | 3000 | proxies `/api/*` to `http://api:4000` |
| `changelog` | `changelog/Dockerfile` (Next.js standalone) | 3001 | proxies `/api/*` to `http://api:4000` |

Browsers never talk to the API container directly: each frontend forwards `/api/*` on its own origin, so session
cookies stay first-party and the Google redirect URI is simply `https://<web domain>/api/auth/callback/google`.

> Status: the Dockerfiles and `docker-compose.yml` are written and the CI workflow builds all three images, but Docker
> is not installed on the development machine, so **the images have not been built or run locally yet**.

## 1. Prepare the server

- Docker Engine and the Compose plugin.
- Two DNS names, for example `internships.example.com` and `changelog.example.com`, pointing at the server.
- A TLS reverse proxy (Caddy is the simplest) that forwards to `localhost:3000` and `localhost:3001`. The API needs no public route.

## 2. Configure

```bash
cp .env.example .env
```

| Variable | Production value |
|---|---|
| `WEB_URL` | `https://internships.example.com` (OAuth redirect and cookie origin; the journey site also reads it at runtime for its "Open the platform" link, so set it on the journey service too) |
| `CHANGELOG_URL` | `https://changelog.example.com` |
| `AUTH_SECRET` | a new 32-byte random secret |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | the production OAuth client (add the production redirect URI: see the Google setup guide) |
| `INITIAL_OWNER_EMAIL` | the first Owner's Google email |
| `ENABLE_TEST_AUTH` | `false` (the API refuses to start in production otherwise) |
| `API_DOCS` | optional `true` to expose Swagger at `/api/docs` in production |
| `STORAGE_DRIVER` | `local` (Docker volume) or `s3` with `S3_*` |
| `GITHUB_REPO` / `GITHUB_TOKEN` | optional live commit feed on the journey site |

`MONGODB_URI` is set by `docker-compose.yml` to the bundled MongoDB. To use Atlas instead, remove the `mongo` service and
set `MONGODB_URI` in `.env`.

## 3. Run

```bash
docker compose up -d --build
docker compose run --rm tools changelog:import     # load the journey chapters and team
docker compose ps                                  # api, web and changelog report "healthy"
```

The first Owner signs in with Google using `INITIAL_OWNER_EMAIL`.

## 4. Example Caddyfile

```caddy
internships.example.com {
  reverse_proxy localhost:3000
}
changelog.example.com {
  reverse_proxy localhost:3001
}
```

## 5. Operations

- **Backups**: `docker compose exec mongo mongodump --archive > backup.archive`, plus the `media` volume.
- **Owner recovery**: `docker compose run --rm tools bootstrap:owner -- --email person@example.com` (idempotent).
- **Logs**: `docker compose logs -f api` (JSON lines with request ids; cookies and OAuth codes are redacted).
- **Updates**: `git pull && docker compose up -d --build`.

## Alternative: managed hosting + Atlas

The API is a plain Node 22 server (`npm run build -w @ijb/api && node api/dist/main.js`) and runs on any container or
Node host (Render, Railway, Fly.io, a VPS). Use MongoDB Atlas and `STORAGE_DRIVER=s3`. The two frontends can run on
Vercel (Root Directory `web` or `changelog`) with `API_INTERNAL_URL` pointing at the API's private or public URL; it is
needed at build time because the `/api/*` proxy target is part of the build.
