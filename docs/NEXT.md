# Next: R1-1 — Real Daily Continuity, Calendar Clock & Disk Entry Checkpoints

**Phase:** 11 (Live Architecture Refactor — Wave R1)  ·  **Depends on:** R0-1  ·  **Size:** M

> Parallel note: **R0-2** (`HF_TOKEN=... python3 tools/probe_cellgemma_prompts.py --out-md docs/notes/cellgemma-prompt-probe.md`) can be run by Kawe at any time before **R2-3**; R1-1 does not depend on it.

## Why

Currently `runDay()` in `src/nest/day.ts` starts from a brand-new `createLifeState()` every morning, `turnGuideNode` increments `turn.day` on **every heartbeat** (jumping day 1 → 7 in a single morning), `enteredAt` is hardcoded to `1970-01-01T00:00:00.000Z`, and `MemoryEntryCheckpointStore` loses pre-entry checkpoints as soon as the process exits. As a result, `origin/life` has been running Groundhog Day (identical state from Dec 8 to Dec 22).

## Context

Read first:
- `docs/architecture/08-live-refactor-rfc.md` (§3 Pillar 1 & §4 Contracts)
- `src/nest/day.ts` and `scripts/day.mjs`
- `src/nest/nodes.ts`, `src/nest/turn-guide.ts`, `src/nest/entry-checkpoints.ts`, `src/nest/heartbeat.ts`

## Steps

1. **Persistent Entry Checkpoint Store (`src/nest/entry-checkpoints.ts`):**
   - Implement `FileEntryCheckpointStore` backed by a JSON file (e.g., `life/state/entry-checkpoints.json`) using `lifeStateToSnapshot` / `lifeStateFromSnapshot` so pre-entry checkpoints survive across separate daily processes.
   - Keep `MemoryEntryCheckpointStore` for fast unit tests.
2. **Separate Calendar Day from Intraday Heartbeat (`src/nest/turn-guide.ts`, `src/nest/nodes.ts`, `src/nest/day.ts`):**
   - Stop incrementing `turn.day` inside `turnGuideNode` on every heartbeat!
   - Instead, advance `turn.day` **once per calendar day** (at the start of a new day wake when continuing an existing Turn, or `day = 1` when entering a new Medium).
   - Keep `turnGuideNode` focused on evaluating leave conditions (`day >= maxDays` or `isNoveltyStagnant(turn.novelty)`) at day boundary / turn end, and update existing tests (`turn-guide.test.ts`, `heartbeat.test.ts`, `sim.test.ts`) to reflect true calendar days vs. intraday beats.
3. **Real Timestamps (`src/nest/nodes.ts`):**
   - Pass an injectable `now?: () => Date` clock (default `() => new Date()`) into `createOrchestratorNode` so `Turn.enteredAt` records the real ISO-8601 timestamp (deterministic in tests via clock injection).
4. **Load Previous State in `runDay()` & CLI (`src/nest/day.ts`, `scripts/day.mjs`):**
   - Add `--state-in <path>` and `--entry-checkpoints <path>` CLI flags (and matching `RunDayOptions`: `stateInPath`, `entryCheckpointsPath`, `now`).
   - When `stateInPath` exists on disk, load it with `loadLifeStateFile` and continue Ray's life; when absent, create fresh initial state.
   - Ensure running `runDay()` twice sequentially with the same `--state-in` / `--state-out` / `--entry-checkpoints` advances `turn.day` from `1` → `2` (NOT `1` → `7`), preserves `body`, `genome`, `deaths`, and preserves entry checkpoints across runs.
5. **Tracking updates:**
   - Tick `R1-1` in `docs/DEVELOPMENT.md`, update the Phase 11 counter & §8 log, and rewrite `docs/NEXT.md` for `R1-2`.

## Acceptance

```bash
npm run build
npm test
```

All existing and new Vitest tests pass:
- `FileEntryCheckpointStore` round-trips full `LifeState` (including typed arrays) across instances.
- Two sequential `runDay` invocations with `--state-in`/`--state-out` advance `turn.day` by 1 per day (not per beat) and carry state forward continuously.
- `Turn.enteredAt` uses real ISO timestamp (never `1970-01-01`).

## Out of scope

- Changing `createLifeState()` default genome from starter to 190-gene/NCA (that is `R1-2`).
- Wiring Surveyor/Translator/CellGemma (that is Wave `R2`).
- Modifying `life.yml` (that is `R5-3`).
