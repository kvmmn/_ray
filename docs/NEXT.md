# Next task: P9-2 — Record GPU cost and time in Langfuse

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P9-3** (weekly contact sheet). Phase 9 is in progress (1/4).

**Phase:** 9, Monitoring  ·  **Depends on:** P9-1 (Langfuse on the graph)  ·  **Size:** medium

## Why

Hobby budget is tiny (ZeroGPU minutes). Kawe needs to see Contact wall time and reserved GPU seconds on the same Langfuse day trace that P9-1 already opens — so quiet days and over-budget days are visible without digging through archives alone.

## Context

```
docs/notes/langfuse.md                 # P9-1 wiring
docs/notes/secrets-layout.md
docs/architecture/05-daily-life.md
docs/notes/cellgemma-space.md          # GPU duration / quota
src/engines/gpu-budget.ts
src/engines/cellgemma*.ts
src/nest/langfuse.ts
src/nest/nodes.ts                      # interaction / quiet-day
src/nest/day.ts
```

Acceptance from DEVELOPMENT: chart (or equivalent observations) in Langfuse.

## Steps

1. On each Contact (and quiet-day fallback), attach observations/metadata to the active Langfuse day trace: wall ms, reserved GPU seconds, medium id, quiet reason when applicable.
2. Keep CI secret-free: missing Langfuse keys still no-op; unit-test the recording path with a mock handler or in-memory sink.
3. Document the field names and how they appear in the Hobby UI (notes under `docs/notes/`).
4. Tick **P9-2**, phase 9 → ۲/۴; rewrite NEXT for **P9-3**.

## Acceptance

```bash
npm test
npm run test:nest
npm run build
# Optional with LANGFUSE_* + mock/real Contact: npm run day — GPU/time fields on the day trace
```

## Out of scope

- Weekly contact sheet (P9-3), Kawe score labels (P9-4).
- Paid Langfuse or new GPU providers.
