# Next task: P5-7 — `npm run day` (local full day with mock)

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P5-8** (30-day mock simulation).

**Phase:** 5, Life graph  ·  **Depends on:** P5-3…P5-6 (heartbeat, turn guide, death, archivist) — done  ·  **Size:** medium

## Why

Kawe and CI need one command that runs a complete local “day” under a minute with the mock engine — graph beats, archive writes, optional checkpoint — without GPU or network.

## Context

```
src/nest/heartbeat.ts       runHeartbeat
src/archive/                JsonlArchivist
package.json                scripts
docs/notes/archivist.md
```

## Steps

1. Add `npm run day` (e.g. `tsx`/`node` script under `scripts/day.mjs` or `src/nest/day.ts`) that:
   - loads/creates LifeState;
   - runs N mock heartbeats (document default, e.g. 6);
   - writes archive under a temp or `tmp/day/` path;
   - prints a one-line summary (beats, deaths, events).
2. Keep under ~1 minute on CI/mock; no HF/Kaggle calls.
3. Tests: invoke the day runner (or its pure core) once; assert archive non-empty and exit path success.
4. Short Persian note `docs/notes/run-day.md`.
5. Tick **P5-7**, phase 5 → ۷/۸, section 8; rewrite NEXT for **P5-8**.

## Acceptance

```bash
npm test
npm run build
npm run day
```

## Out of scope

- 30-day simulation (**P5-8**).
- GitHub Actions `life.yml` (**P6-2**).
- Observer journal (**P7**).
