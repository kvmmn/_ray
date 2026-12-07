# Next task: P6-8 — keep the daily scheduler alive

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P6-9** (secrets audit) — next task of phase 6.

**Phase:** 6, Daily automation  ·  **Depends on:** P6-7 (notify) — done  ·  **Size:** small

## Why

GitHub disables cron on public repos that look inactive. The daily `life` commit is the heartbeat that keeps the schedule alive; document the policy and any watcher/fallback so Kawe knows what to check if a morning is missed.

## Context

```
docs/architecture/05-daily-life.md   scheduler keep-alive
docs/notes/life-yml.md
docs/notes/notify.md
.github/workflows/life.yml
Q-07 in DEVELOPMENT.md
```

Acceptance from DEVELOPMENT: document.

## Steps

1. Write Persian note `docs/notes/scheduler-keepalive.md`: why the daily life commit matters, how to re-enable Actions if cron slept, pointer to nest guardian (P8-7) as later backup.
2. Optionally add a short checklist to `life-yml.md` / README for Kawe.
3. Tick **P6-8**, phase 6 → ۸/۹, section 8; rewrite NEXT for **P6-9**.

## Acceptance

```bash
npm test
npm run build
# Doc exists and is linked from DEVELOPMENT / life notes
```

## Out of scope

- Implementing the Vercel nest guardian (**P8-7**).
- Secrets search audit (**P6-9**).
