# Next task: P8-5 — navigation preview + confirm; queue order

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P8-6** (journal + video pages) — next task of phase 8.

**Phase:** 8, Nest web & world intake  ·  **Depends on:** P8-4 (doorman) — done  ·  **Size:** medium

## Why

After the doorman admits a world image, Kawe should see a dry-run navigation preview (signals / suggested force rules), confirm, and place it in the intake queue with reorderable order — the phone→queue path in `docs/architecture/06-world-intake.md`.

## Context

```
docs/architecture/06-world-intake.md
nest/api/intake.js
nest/lib/doorman.js
nest/lib/intake-store.js
docs/notes/nest-vercel.md
src/   # signal navigator / medium rules may inform the dry-run
```

Acceptance from DEVELOPMENT: a world from the phone reaches the queue.

## Steps

1. After successful doorman intake, show a preview step on `/new` (or `/new/preview`): dry-run navigation summary + confirm.
2. On confirm, append to a durable queue (Blob or equivalent) with an order index; allow simple reorder (up/down or drag) for queued items.
3. Keep glossary names; document any new Env in `secrets-layout.md` / `nest-vercel.md`.
4. Tick **P8-5**, phase 8 → ۵/۸; rewrite NEXT for **P8-6**.

## Acceptance

```bash
npm test
npm run test:nest
npm run build
npm --prefix nest run build
# Plus: upload → preview → confirm → item appears in queue (manual or smoke)
```

## Out of scope

- Journal / video gallery pages — **P8-6**.
- Nest guardian cron — **P8-7**.
- Full Playwright mobile timing suite — **P8-8**.
