# Nest (`nest/`)

Lightweight Vercel Hobby shell for Ray.

- P8-1: static home
- P8-2: Kawe-only password gate (`NEST_PASSWORD`)
- P8-3–P8-5: world intake, doorman, preview → queue
- P8-6: `/journal` + `/video` reading `life` branch artifacts via `/api/life`

Life / GPU / cron stay in GitHub Actions + `life` branch.

## Local

```bash
cd nest
npm ci
npm test
npm run build
# Full gate + APIs: vercel dev (needs env)
```

## Deploy

Vercel project root directory: `nest`. See `docs/notes/nest-vercel.md`.
