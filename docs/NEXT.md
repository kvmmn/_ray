# Next task: P5-5 — death keeper + checkpoint rollback

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P5-6** (archivist / JSONL events).

**Phase:** 5, Life graph  ·  **Depends on:** P5-2 (SQLite checkpointer), P5-3 (heartbeat), P5-4 (turn guide) — done  ·  **Size:** medium

## Why

Ray can die (vitality or coherence → 0). Death must be detected, recorded for the archive, and **rolled back** to the checkpoint from Medium entry via LangGraph time travel — Ray itself remembers nothing of the death; the archive does.

## Context

```
src/nest/heartbeat.ts          node chain
src/nest/checkpointer.ts        SqliteSaver / loadLifeThread
src/nest/types.ts              Turn.checkpointId, LifeState.deaths
docs/architecture/01-agents.md DeathKeeper
docs/architecture/02-stack.md  LangGraph time travel
```

## Steps

1. Add a `death_keeper` node (after `self` or as a graph branch): if `body.vitality <= 0` or `body.coherence <= 0` → death.
2. On death: increment `deaths`; restore LifeState from the Turn’s entry checkpoint (`checkpointId` / thread time travel); clear ephemeral death knowledge from body/genome as policy requires (Ray forgets; document).
3. Tests: force a dead body → restore prior checkpoint values; `deaths` increments; no crash without checkpointer (document fallback).
4. Short Persian note `docs/notes/death-keeper.md`.
5. Tick **P5-5**, phase 5 → ۵/۸, section 8; rewrite NEXT for **P5-6**.

## Acceptance

```bash
npm test
npm run build
```

## Out of scope

- Archivist JSONL (**P5-6**).
- Observer journal prose (**P7**).
- Changing vitality physics beyond a test fixture / forced zero.
