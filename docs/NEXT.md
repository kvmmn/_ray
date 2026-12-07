# Next task: P8-2 — password gate for Kawe only

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P8-3** (mobile world upload page) — next task of phase 8.

**Phase:** 8, Nest web & world intake  ·  **Depends on:** P8-1 (nest on Vercel) — done  ·  **Size:** small–medium

## Why

The nest will hold journal and uploads. Until artists exist, only Kawe should see anything beyond a login screen — simple password gate on Hobby is enough.

## Context

```
docs/notes/nest-vercel.md
nest/
docs/architecture/06-world-intake.md
docs/notes/secrets-layout.md
```

Acceptance from DEVELOPMENT: without the password, only the login page is visible.

## Steps

1. Add a minimal password gate (Vercel Password Protection and/or a small nest login page using an env var — never commit the password).
2. Document the secret name in `docs/notes/nest-vercel.md` / secrets-layout; Kawe sets the value in Vercel Env.
3. Tick **P8-2**, phase 8 → ۲/۸; rewrite NEXT for **P8-3**.

## Acceptance

```bash
npm test
npm run build
# Plus: unauthenticated visit shows only login
```

## Out of scope

- Full gallery / world upload (**P8-3+**).
- Nest guardian cron (**P8-7**).
