# Next task: P6-6 — retries and quiet-day fallbacks

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P6-7** (daily notify Kawe) — next task of phase 6.

**Phase:** 6, Daily automation  ·  **Depends on:** P6-5 (quality gates) — done  ·  **Size:** medium

## Why

When GPU / CellGemma is unavailable, the day must still complete: one retry, then quiet day (outer strand only), with the reason recorded so the observer can explain it later.

## Context

```
docs/architecture/05-daily-life.md   GPU → Kaggle → quiet day
src/engines/gpu-budget.ts            quiet day already sketched
src/engines/respond-with-budget.ts
docs/notes/gpu-budget.md
docs/notes/quality-gates.md
.github/workflows/life.yml
```

Acceptance from DEVELOPMENT: simulated GPU failure reaches quiet day.

## Steps

1. Wire day / heartbeat path so a failed CellGemma (or forced fixture) retries once, then enters quiet day: no inner GeneShift from GPU; outer/NCA + self still run; archive records the fallback reason.
2. Unit test: mock GPU failure → quiet day result; quality gates still can pass on media.
3. Optional: document env flag to force quiet day in Actions.
4. Persian note `docs/notes/quiet-day.md`; tick **P6-6**, phase 6 → ۶/۹, section 8; rewrite NEXT for **P6-7**.

## Acceptance

```bash
npm test
npm run build
```

## Out of scope

- Real notify channel (**P6-7**).
- Keeping the scheduler alive doc-only (**P6-8**).
- Secrets audit (**P6-9**).
