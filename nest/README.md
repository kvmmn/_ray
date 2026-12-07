# Nest (`nest/`)

Lightweight Vercel Hobby shell for Ray (P8-1) with a Kawe-only password gate (P8-2).

- Life / GPU / cron stay in GitHub Actions + `life` branch.
- Public surface without a session: login page only (`index.html`).
- Authenticated home: `home.html` behind Edge Middleware + `NEST_PASSWORD`.

## Local

```bash
cd nest
npm ci
npm test
npm run build
# open dist/index.html — login UI only; /api/* needs `vercel dev` for a full gate
```

Set `NEST_PASSWORD` in the environment when exercising `/api/login` locally (e.g. `vercel env pull` or export by hand — never commit the value).

## Deploy

Vercel project root directory: `nest`. See `docs/notes/nest-vercel.md`.
