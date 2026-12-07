# Next task: P5-1 — LangGraph.js + `LifeState`

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P5-2** (SQLite checkpointer).

**Phase:** 5, Life graph  ·  **Depends on:** phase 4 engines usable (mock + CellGemma + GeneShift + GPU budget) — done; **P4-5** Kaggle still deferred  ·  **Size:** medium

## Why

Daily life is a graph of agents (orchestrator, turn navigator, surveyor, translator, interaction engine, self). P5-1 stands up **LangGraph.js** with a typed `LifeState` and proves an empty (or minimal) graph can run and persist state — the skeleton every later P5 node hangs on.

## Context

```
docs/DEVELOPMENT.md §2.1     LifeState = { body, genome, turn, queue, deaths }
docs/architecture/02-stack.md  LangGraph.js persistence
docs/architecture/04-code-layout.md  nest/ for the graph
src/engines/*                mock / cellgemma / gene-shifts / gpu-budget (P4)
package.json                 no LangGraph dep yet
```

## Steps

1. Add LangGraph.js (and minimal peers if required) as a dependency; keep the install free/light — no paid services.
2. Create `src/nest/` (or the layout name in architecture): define `LifeState` matching the type contract in `docs/DEVELOPMENT.md` §2.1 (change only with a line in `docs/decisions.md`).
3. Build a minimal graph: at least one no-op / identity node that accepts `LifeState` and returns it; compile and invoke once in a test.
4. Persist: simplest in-memory or file snapshot of the run result is enough for P5-1; full SQLite checkpointer is **P5-2**.
5. Short Persian note `docs/notes/life-graph.md` (what ran, where state lives).
6. Tick **P5-1**, phase 5 → ۱/۸, section 8; rewrite NEXT for **P5-2**.

## Acceptance

```bash
npm test
npm run build
```

## Out of scope

- SQLite checkpointer (**P5-2**).
- Full heartbeat nodes (**P5-3**).
- `npm run day` (**P5-7**).
- Observer / journal (**P7**).
