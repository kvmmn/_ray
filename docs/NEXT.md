# Next task: P6-2 — `life.yml` daily schedule

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P6-3** (daily world + Ray render) — next task of phase 6.

**Phase:** 6, Daily automation  ·  **Depends on:** P6-1 (`life` branch layout) — done  ·  **Size:** medium

## Why

Ray must wake without human intervention. GitHub Actions on a public repo is free; a cron at an off-round Berlin morning minute plus `workflow_dispatch` starts the day. This task lands the workflow skeleton that checks out code + the `life` branch and can run a mock day successfully by hand.

## Context

```
docs/architecture/05-daily-life.md   daily wake, 06:17 Berlin
docs/notes/life-branch.md            life memory layout
docs/notes/run-day.md                npm run day / runDay
.github/workflows/ci.yml             existing CI pattern
src/nest/day.ts                      runDay
```

Acceptance from DEVELOPMENT: one successful manual (`workflow_dispatch`) run.

## Steps

1. Add `.github/workflows/life.yml`:
   - `schedule`: cron for ~06:17 Europe/Berlin (express as UTC cron; document the Berlin intent in comments). Prefer a non-round minute.
   - `workflow_dispatch` for manual runs.
   - Job: checkout `main` (or default) for code; fetch/checkout the `life` branch contents into a known path (or dual checkout) so `state/`, `events/`, etc. are writable.
   - Install Node deps; run a **mock** day (`npm run day` or equivalent) writing archive under the life tree (e.g. `events/`).
   - Commit + push changes **to `life` only** (bot identity / `GITHUB_TOKEN` with contents write). Skip commit if nothing changed.
2. Keep the first version cheap: no GPU Space call required for acceptance; mock path is enough for “manual run succeeded”.
3. Document how to trigger and where artifacts land in `docs/notes/life-yml.md` (Persian, rtl).
4. Tick **P6-2**, phase 6 → ۲/۹, section 8; rewrite NEXT for **P6-3**.

## Acceptance

```bash
npm test
npm run build
# After push: Actions → life.yml → Run workflow (manual) succeeds
# life branch gains a commit from the run (or an intentional no-op note in the job log)
```

## Out of scope

- Real CellGemma / GPU in the workflow (**later / P6-6**).
- World SDF render + Ray overlay (**P6-3**).
- ffmpeg video (**P6-4**).
- Quality gates (**P6-5**).
- Notify Kawe (**P6-7**).
