# Next task: P5-8 — 30-day mock simulation

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P6-1** (`life` branch layout) — first task of phase 6.

**Phase:** 5, Life graph  ·  **Depends on:** P5-7 (`npm run day`) — done  ·  **Size:** medium

## Why

Prove the life loop is stable over a longer mock horizon: ~30 days of heartbeats without errors, genome distance grows, and at least one death+rollback is observed.

## Context

```
src/nest/day.ts              runDay
src/nest/death-keeper.ts     deaths / rollback
src/genome/distance.ts       genomeDistance
docs/notes/run-day.md
```

## Steps

1. Add a simulation helper (e.g. `runSimulation({ days: 30, beatsPerDay })` or extend `runDay`) that chains days on one LifeState + archive.
2. Force or naturally hit at least one death (fixture vitality collapse mid-run is OK if documented).
3. Assert: no throw; `deaths >= 1`; genome distance from day-0 seed above a small threshold; archive has death + heartbeat events.
4. Keep runtime reasonable for CI (mock only; tune beats if needed).
5. Short Persian note `docs/notes/sim-30d.md`.
6. Tick **P5-8**, phase 5 → ۸/۸ (complete except deferred P4-5), section 8; rewrite NEXT for **P6-1**.

## Acceptance

```bash
npm test
npm run build
```

## Out of scope

- Real GPU / CellGemma in the sim.
- `life` branch + Actions (**P6**).
- Observer journal (**P7**).
