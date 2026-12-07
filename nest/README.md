# Nest (`nest/`)

Lightweight Vercel Hobby shell for Ray.

- P8-1: static home
- P8-2: Kawe-only password gate (`NEST_PASSWORD`)
- P8-3: mobile “دنیای تازه” upload → `/api/intake` stub (Blob when `BLOB_READ_WRITE_TOKEN` is set)

Life / GPU / cron stay in GitHub Actions + `life` branch.

## Local

```bash
cd nest
npm ci
npm test
npm run build
# Full gate + intake: vercel dev (needs env)
```

## Deploy

Vercel project root directory: `nest`. See `docs/notes/nest-vercel.md`.
