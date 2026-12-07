# Next task: P4-7 — daily GPU budget and «quiet day»

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P5-1** (first task of phase 5 — life graph / daily loop; check `docs/DEVELOPMENT.md` section 4).

**Phase:** 4, Interaction engines  ·  **Depends on:** P4-4 (client), P4-6 (GeneShift apply) — done; P4-5 (Kaggle) **deferred**  ·  **Size:** medium

## Why

ZeroGPU free tier is ~5 minutes/day and quota is charged by the Space `duration=` reservation (~60s per call → ~5 Contacts/day). Ray’s day must stop calling CellGemma when the budget is gone (or the Space fails) and fall into a **quiet day**: live on the outer strand only; the observer notes why. Without this, a failed or over-quota call breaks the daily loop.

## Context

```
docs/notes/cellgemma-space.md   cold/warm ~15s; duration=60; ~5 Contacts/day
docs/architecture/05-daily-life.md   fallback: retry → (Kaggle deferred) → quiet day
src/engines/cellgemma.ts        InteractionEngine + retries
src/engines/gene-shifts.ts      applyGeneShiftsToGenome (P4-6)
src/engines/types.ts            InteractionEngine, GeneShift
docs/notes/kaggle-fallback.md   scaffold only; Kawe deferred live Kaggle (Q-09)
```

**Policy (Kawe, 2026-12-07):** do **not** call Kaggle for now. Quiet day comes after HF retry exhaustion / quota / config errors.

## Steps

1. Add a small pure module (e.g. `src/engines/gpu-budget.ts` or `src/life/gpu-budget.ts`):
   - Track spent GPU-seconds for a calendar day (UTC or Europe/Berlin — pick one, document it).
   - Constants from notes: daily cap **300s**, per-call reserve **60s** (or read from env with safe defaults).
   - `canSpend(reserveSec) → boolean`; `recordSpend(sec)`; serialize/deserialize for a day file or in-memory store interface.
2. Define `QuietDayReason` (quota | space_error | config | …) and a helper that chooses:
   - call CellGemma when budget allows;
   - else return quiet-day outcome (no GeneShift apply; outer strand unchanged by CellGemma).
3. Thin orchestrator (unit-testable, not full P5 graph): e.g. `respondWithBudget(engine, genome, perturbation, budget) → { shifts } | { quiet: reason }`. On engine throw after retries → quiet (do not crash the day).
4. Tests: under budget → shifts; over budget → quiet without calling fetch; engine failure → quiet; day rollover resets spend.
5. Short Persian note `docs/notes/gpu-budget.md` (cap, duration, quiet-day meaning, no Kaggle for now).
6. Tick **P4-7**, phase 4 → ۶/۷ (P4-5 still unticked/deferred), section 8; rewrite NEXT for **P5-1**.

## Acceptance

```bash
npm test
npm run build
```

## Out of scope

- Live Kaggle push (**P4-5** deferred).
- Full daily life graph / LangGraph wiring (**P5**).
- Observer journal prose (**P6**).
- Changing ZeroGPU `duration` on the Space (already 60 in scaffold).
