# Next task: P8-7 — nest guardian (missed-day notify)

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P8-8** (Playwright mobile browser test with per-step timings) — next task of phase 8.

**Phase:** 8, Nest web & world intake  ·  **Depends on:** P8-6 (journal + video pages) — done  ·  **Size:** small–medium

## Why

If the daily life run did not land (no journal/frame for “today”), Kawe should hear about it. A nest-side or Vercel cron guardian checks and notifies — backup to the Actions keepalive story in P6-8 / Q-07.

## Context

```
docs/notes/nest-vercel.md
docs/notes/scheduler-keepalive.md
docs/notes/life-yml.md
nest/api/life.js          # already reads life-branch listing
src/nest/notify.ts        # daily notify pattern (GitHub issue comment)
```

Acceptance from DEVELOPMENT: test with a missing day.

## Steps

1. Add a guardian check (Vercel Cron on Hobby if available, or documented GitHub Actions cron calling a nest/API or script) that detects a missing `life` journal/frame for the expected UTC date.
2. On miss, send a clear notify (reuse issue-comment channel or nest-documented path) — no secrets in git.
3. Add a test that simulates a missing day and asserts the notify path fires.
4. Tick **P8-7**, phase 8 → ۷/۸; rewrite NEXT for **P8-8**.

## Acceptance

```bash
npm test
npm run test:nest
npm run build
# Plus: missing-day fixture triggers notify in test
```

## Out of scope

- Full Playwright mobile timing suite — **P8-8**.
