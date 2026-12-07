# Next task: P8-1 — Vercel nest project (`nest/`)

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P8-2** (password gate for Kawe) — next task of phase 8.

**Phase:** 8, Nest web & world intake  ·  **Depends on:** P7-5 (auto journal) — done  ·  **Size:** medium

## Why

Ray needs a small public nest on Vercel Hobby: a home for journal, video, and later world upload — without turning Vercel into the life engine (Actions stay the heartbeat).

## Context

```
docs/architecture/04-code-layout.md
docs/architecture/05-daily-life.md
docs/architecture/06-world-intake.md
docs/notes/secrets-layout.md   Vercel env names
docs/constraints.md            Hobby limits
```

Acceptance from DEVELOPMENT: a live URL.

## Steps

1. Scaffold `nest/` (lightweight Vite/Next or static+API as fits Hobby) linked from the monorepo; document deploy target.
2. Create / connect the Vercel project for this repo (Kawe’s account) and deploy a minimal page that proves the nest is alive.
3. Persian note `docs/notes/nest-vercel.md` with URL and how to redeploy; tick **P8-1**, phase 8 → ۱/۸; rewrite NEXT for **P8-2**.
4. Do not put secrets in the repo; use Vercel Env for anything sensitive later.

## Acceptance

```bash
npm test
npm run build
# Plus: live nest URL reachable
```

## Out of scope

- Password login (**P8-2**).
- World upload / gatekeeper (**P8-3+**).
- Daily guardian cron (**P8-7**).
