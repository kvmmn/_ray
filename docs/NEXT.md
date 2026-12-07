# Next task: P5-3 — heartbeat nodes with mock engine

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P5-4** (turn navigator / novelty / queue).

**Phase:** 5, Life graph  ·  **Depends on:** P5-1 (LifeState + graph), P5-2 (SQLite checkpointer) — done  ·  **Size:** large-ish / keep focused on one full mock heartbeat

## Why

An empty nest graph is not a day. P5-3 adds the first real heartbeat path: orchestrator → turn navigator stub → surveyor/translator stubs → **interaction engine (mock)** → self step — enough that one compiled run advances `LifeState` deterministically without GPU.

## Context

```
src/nest/graph.ts              LifeStateAnnotation, createLifeGraph, checkpointer hook
src/nest/checkpointer.ts        openLifeCheckpointer / loadLifeThread
src/engines/mock.ts            createMockEngine
src/engines/gene-shifts.ts     applyGeneShiftsToGenome
src/engines/gpu-budget.ts      respondWithBudget (optional for mock — no GPU)
src/agents/…                   surveyor etc. may already exist — reuse lightly
docs/architecture/01-agents.md
```

## Steps

1. Replace/extend the single `nest` identity node with named nodes matching the plan (at least: orchestrator, interaction, self; stubs OK for navigator/surveyor/translator if thin).
2. Interaction node: call `createMockEngine().respond` + `applyGeneShiftsToGenome` (or document why shifts are deferred to a later node).
3. Self node: advance body via existing `step` / tendencies with seeded RNG — deterministic.
4. One test: full heartbeat invoke with mock + optional SQLite thread; genome/body change in a stable way; no network.
5. Short Persian note update (`docs/notes/life-graph.md` or `heartbeat.md`).
6. Tick **P5-3**, phase 5 → ۳/۸, section 8; rewrite NEXT for **P5-4**.

## Acceptance

```bash
npm test
npm run build
```

## Out of scope

- Real novelty / week / queue policy (**P5-4**).
- Death keeper time travel (**P5-5**).
- Live CellGemma in the graph (keep mock for this task).
- `npm run day` (**P5-7**).
