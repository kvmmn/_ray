# Next task: P5-2 — SQLite file checkpointer

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P5-3** (heartbeat nodes with mock).

**Phase:** 5, Life graph  ·  **Depends on:** P5-1 (LangGraph + `LifeState`) — done  ·  **Size:** medium

## Why

Ray’s life is one LangGraph thread. After each node, state must land on disk so a crash, death rollback, or next day’s wake can resume. P5-1 only had a JSON snapshot helper; P5-2 wires a **SQLite file checkpointer** and proves restore from a saved point.

## Context

```
src/nest/graph.ts            createLifeGraph / LifeStateAnnotation
src/nest/state.ts            serializeLifeState (JSON helper — keep)
docs/architecture/02-stack.md  LangGraph persistence + time travel
docs/notes/life-graph.md     P5-1 note
```

Prefer LangGraph’s SQLite saver if the JS package exposes one (or a small `better-sqlite3` / `node:sqlite` adapter implementing `BaseCheckpointSaver`). Stay free/local — no paid hosted checkpointer.

## Steps

1. Add a SQLite checkpointer module under `src/nest/` (e.g. `checkpointer.ts`) that opens a file path and plugs into `graph.compile({ checkpointer })`.
2. Run a minimal graph with `thread_id`; after invoke, open a fresh graph/checkpointer and resume / read the checkpoint — state matches.
3. Document where the DB file should live later on the `life` branch (`state/` …) but for tests use a temp path.
4. Tests: save → reload; two thread ids stay isolated.
5. Short update to `docs/notes/life-graph.md` (or `docs/notes/checkpointer.md`).
6. Tick **P5-2**, phase 5 → ۲/۸, section 8; rewrite NEXT for **P5-3**.

## Acceptance

```bash
npm test
npm run build
```

## Out of scope

- Full agent nodes (**P5-3**).
- Death time-travel policy (**P5-5**).
- `life` branch layout (**P6-1**).
