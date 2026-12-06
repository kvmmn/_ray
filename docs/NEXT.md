# Next task: P1-4 — state serialization (`serialize` / `deserialize` to JSON)

> Any agent: this is the only task to do now. When it is done, follow step 5 of `AGENTS.md` and rewrite this file for **P1-5** (see `docs/DEVELOPMENT.md` section 4, phase 1).

**Phase:** 1, Ray itself  ·  **Depends on:** P1-3 (done)  ·  **Size:** small–medium, about 1–2 hours

## Why

Ray wakes up once per day in GitHub Actions (Phase 6), loads its saved state from the `life` branch, lives for several steps, and writes the new state back as JSON. Checkpoints before entering a world and rollback after death (Phase 5) also depend on exact state round-tripping: saving Ray mid-run, deserializing from JSON, and continuing must produce the exact same state as an uninterrupted run. Right now, `SelfState` holds live objects (`Membrane`, `Channel`, `Trace`, `SeededRng`) and innate tendencies (`breathTendency`, `echoTendency`) hold private closure variables (`lastNote`, `lastTouchNote`, `signalCount`, `spawned`) that cannot be saved or restored yet.

## Current state

```
src/self/
  body.ts                 birthBody(), soften() — pure, deterministic
  body.test.ts            Vitest unit tests for body.ts
  channel.ts              createChannel(now?) — private queue: Stimulus[], no peek/restore yet
  express.ts              createExpression(canvas, membrane) — browser renderer
  field.ts                createField(), resizeField(), advanceField() — pure, deterministic
  germ.ts                 germinate(canvas) — browser entry using createSelfState() + createPulse() + createExpression()
  membrane.ts             createMembrane() — Map<string, Tendency>
  pulse.ts                createPulse({ state, rng?, onFrame }) — rAF loop delegating to step(state, rawDt, rng)
  rng.ts                  createRng(seed), restoreRng(state) — deterministic Mulberry32 PRNG with getState(): number
  rng.test.ts             Vitest tests for PRNG determinism, state restore, and end-to-end Ray reproducibility
  step.ts                 SelfState { body, field, membrane, channel, trace, clock, rng? }, createSelfState(), step()
  step.test.ts            Vitest Node unit tests for createSelfState() and step()
  trace.ts                createTrace(now?) — private entries: TraceEntry[] (max 48, newest-first), no restore yet
  types.ts                Stimulus, TraceEntry, Body, Field, PulseContext, Tendency
  tendencies/breath.ts    breathTendency(attachedAt?) — private closure state: lastNote, lastTouchNote
  tendencies/echo.ts      echoTendency(attachedAt?) — private closure state: signalCount, spawned; spawns "echo"
```

## Target state

```
src/self/
  serialize.ts            serialize(state) -> string (JSON) & deserialize(json) -> SelfState (with schema version)
  serialize.test.ts       Vitest tests proving serialize -> deserialize -> continue === uninterrupted run
  channel.ts              createChannel(now?, initialQueue?) + peek() (or list()) for non-destructive queue snapshot
  trace.ts                createTrace(now?, initialEntries?) preserving order and MAX_TRACE cap
  tendencies/breath.ts    breathTendency(...) exposes/accepts internal state (attachedAt, lastNote, lastTouchNote)
  tendencies/echo.ts      echoTendency(...) & echoChildTendency(attachedAt) expose/accepts internal state (attachedAt, signalCount, spawned)
  step.ts                 SelfState remains compatible; createSelfState() unchanged for existing callers
```

## Steps

1. Make internal simulation state inspectable and restorable without changing any section 2.1 type contract (`Body` in `docs/DEVELOPMENT.md`):
   - In `src/self/channel.ts`, add `list(): Stimulus[]` (non-destructive copy of queued stimuli) and an optional `initialQueue?: Stimulus[]` parameter to `createChannel(now?, initialQueue?)`.
   - In `src/self/trace.ts`, add an optional `initialEntries?: TraceEntry[]` parameter to `createTrace(now?, initialEntries?)` (cloning entries and enforcing `MAX_TRACE`).
   - In `src/self/tendencies/breath.ts`, allow restoring `{ attachedAt?, lastNote?, lastTouchNote? }` (keeping `breathTendency(attachedAt?: number)` backwards-compatible) and provide a way to read `{ attachedAt, lastNote, lastTouchNote }` during serialization.
   - In `src/self/tendencies/echo.ts`, allow restoring `{ attachedAt?, signalCount?, spawned? }` on `"echo-seed"` (keeping `echoTendency(attachedAt?: number)` backwards-compatible), extract a helper (e.g. `echoChildTendency(attachedAt)`) for the spawned `"echo"` tendency so deserialization can reattach it directly, and provide a way to read `{ attachedAt, signalCount, spawned }` during serialization.
2. Create `src/self/serialize.ts`:
   - Define a versioned `SerializedSelfState` JSON shape (`version: 1`) containing:
     - `body` (deep-cloned `Body`, including `form: number[]`),
     - `field` (deep-cloned `Field`, including `pressure`),
     - `clock: number`,
     - `rngState: number | null` (`state.rng ? state.rng.getState() : null`),
     - `trace: TraceEntry[]`,
     - `channel: Stimulus[]` (any pending queued stimuli),
     - `tendencies`: ordered array of serialized built-in tendencies (`"breath"`, `"echo-seed"`, `"echo"`) with their internal state.
   - Export `serialize(state: SelfState): string` (returns JSON string via `JSON.stringify`, throwing on unsupported non-JSON / invalid state if appropriate) and `deserialize(json: string): SelfState`:
     - Parses and validates the JSON structure and `version` (throwing a clear `Error` on malformed JSON, wrong version, or missing required fields).
     - Rebuilds `SelfState` with `channel` and `trace` clocks bound to `() => state.clock`, restores `state.rng` via `restoreRng(rngState)` when `rngState !== null`, and reattaches all serialized tendencies in their original order with their restored closure state.
     - Ensures returned `body`, `field`, `trace`, and `channel` share no mutable references with any input object.
3. Keep browser behaviour (`src/self/germ.ts`, `src/self/pulse.ts`, `src/self/express.ts`) unchanged.
4. Write `src/self/serialize.test.ts` running in Node:
   - **Save / restore / continue equivalence (uninterrupted run test):** run Ray with `createSelfState({ width: 800, height: 600, seed: 2026 })` for 240 steps with `"touch"` and `"signal"` stimuli (some before the split, some after, including crossing the `"echo"` spawn threshold across the boundary AND another test splitting after `"echo"` has already spawned). Split a second run at step 100 via `deserialize(serialize(state))` and continue for the remaining 140 steps. Assert deep equality of `body`, `field`, `clock`, `trace.list()`, `channel.list()`, `membrane.list().map(({ id, attachedAt }) => ({ id, attachedAt }))`, and `rng.getState()` between the uninterrupted run and the resumed run.
   - **Breath cooldown & note timer continuity:** split right before `breath`'s `"still becoming"` timer (~11s) and right after a touch (`lastTouchNote`) to verify timers do not reset on deserialize.
   - **Pending queued stimuli preservation:** queue stimuli on `state.channel` before `serialize(state)` without stepping, then `deserialize` and `step` — verify stimuli are drained and applied identically.
   - **No-seed state (`rng === undefined`) round-trip:** verify `serialize`/`deserialize` preserves `rng: undefined` cleanly.
   - **Error handling:** invalid JSON, unsupported `version`, and missing required fields throw clear errors.

## Acceptance (all must pass)

```bash
npm test           # body.test.ts + step.test.ts + rng.test.ts + serialize.test.ts pass in Node
npm run build      # no type errors
npm run dev        # browser prototype still renders and responds identically
```

CI on the pull request must be green (prototype build + tests, golden render).

## Out of scope

- Headless PNG rendering of Ray (that is **P1-5**).
- Full invariant / property test suite expansion across all self modules (that is **P1-6**).
- Golden reference frames for Ray (that is **P1-7**).
- Serializing arbitrary user-defined custom tendency closures (only the built-in tendencies `"breath"`, `"echo-seed"`, and `"echo"` are required in Phase 1).
- Changing any type contract in `docs/DEVELOPMENT.md` section 2.1.

## When done

- Tick **P1-4** in `docs/DEVELOPMENT.md`, set phase 1 progress to 4/7, add a line to section 8.
- Rewrite this file for **P1-5: headless PNG rendering of a Ray frame (`npm run snapshot`)**, with the same sections: why, current state, target state, steps, acceptance, out of scope, when done.
