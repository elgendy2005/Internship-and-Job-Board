# Deployment

The target is **Docker Compose on a VPS**: MongoDB, the platform (`web`) and the Development Journey (`changelog`),
with uploaded screenshots on a persistent volume. An S3-compatible adapter is included for object storage.

> Status: the Dockerfile and `docker-compose.yml` were written and their YAML validated, but Docker was not available on
> the development machine, so **the images have not been built or run yet**. Build them once on a machine with Docker
> before the demo.

## 1. Prepare the server

- Docker Engine and the Compose plugin.
- Two DNS names, for example `internships.example.com` and `changelog.example.com`, pointing at the server.
- A TLS reverse proxy (Caddy is the simplest) that forwards to `localhost:3000` and `localhost:3001`.

## 2. Configure

```bash
cp .env.example .env
```

| Variable | Production value |
|---|---|
| `WEB_URL` / `AUTH_URL` | `https://internships.example.com` |
| `CHANGELOG_URL` | `https://changelog.example.com` |
| `AUTH_SECRET` | a new 32-byte random secret |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | the production OAuth client (add the production redirect URI: see the Google setup guide) |
| `INITIAL_OWNER_EMAIL` | the first Owner's Google email |
| `ENABLE_TEST_AUTH` | `false` (the server refuses to start in production otherwise) |
| `AUTH_TRUST_HOST` | `true` (behind the reverse proxy) |
| `STORAGE_DRIVER` | `local` (Docker volume) or `s3` with `S3_*` |
| `GITHUB_REPO` / `GITHUB_TOKEN` | optional live commit feed on the journey site |

`MONGODB_URI` is set by `docker-compose.yml` to the bundled MongoDB. To use Atlas instead, remove the `mongo` service and
set `MONGODB_URI` in `.env`.

## 3. Run

```bash
docker compose up -d --build
docker compose run --rm tools changelog:import     # load the journey chapters and team
docker compose ps                                  # web and changelog report "healthy"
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
- **Logs**: `docker compose logs -f web`.
- **Updates**: `git pull && docker compose up -d --build`.

## Alternative: Vercel + Atlas

Both apps also run on any Node 22 host. On Vercel use MongoDB Atlas and set `STORAGE_DRIVER=s3` (Vercel has no persistent
disk). Set the **Root Directory** of each Vercel project to `apps/web` or `apps/changelog`.
