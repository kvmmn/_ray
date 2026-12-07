# Next task: P6-7 — daily notify Kawe

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P6-8** (keep scheduler alive) — next task of phase 6.

**Phase:** 6, Daily automation  ·  **Depends on:** P6-6 (quiet day) — done  ·  **Size:** small–medium

## Why

Kawe should get a short daily ping: one sentence, today’s still, link to the video — without opening the repo. Channel is Kawe’s call (email / Telegram / GitHub notification).

## Context

```
docs/architecture/05-daily-life.md   notify Kawe
docs/notes/life-yml.md
docs/notes/quiet-day.md
.github/workflows/life.yml
life/frames/ latest.png + latest.mp4
```

Acceptance from DEVELOPMENT: one real message delivered.

## Steps

1. Ask / use an existing decision for the channel; if none, pick a minimal GitHub issue comment or `repository_dispatch` / email via Actions that Kawe already has secrets for — document in `docs/notes/notify.md` and `docs/decisions.md` if new.
2. Add a notify step to `life.yml` after quality gates (skip or soften when media was unpublished).
3. Prove one manual workflow run delivers a real message.
4. Tick **P6-7**, phase 6 → ۷/۹, section 8; rewrite NEXT for **P6-8**.

## Acceptance

```bash
npm test
npm run build
# Plus: one real notify from a workflow_dispatch run
```

## Out of scope

- Scheduler keep-alive write-up (**P6-8**).
- Secrets layout audit (**P6-9**).
- Observer journal (**P7**).
