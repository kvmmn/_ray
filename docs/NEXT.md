# Next task: P1-3 — seeded RNG for reproducible runs

> Any agent: this is the only task to do now. When it is done, follow step 5 of `AGENTS.md` and rewrite this file for **P1-4** (see `docs/DEVELOPMENT.md` section 4, phase 1).

**Phase:** 1, Ray itself  ·  **Depends on:** P1-2 (done)  ·  **Size:** small, about 1 hour

## Why

Ray's daily runs, checkpoints, golden-frame checks (P1-7), and replay/debugging require deterministic execution: given the same seed and the same sequence of stimuli and `dt` steps, two runs must arrive at the exact same state. Right now, `step(state, dt, rng)` in `src/self/step.ts` defaults to `Math.random`, there is no seeded PRNG helper, and timestamps in `channel.ts`, `trace.ts`, `tendencies/breath.ts`, and `tendencies/echo.ts` still call wall-clock `performance.now()`, which causes two identical runs to diverge in `at` and `attachedAt` values.

## Current state

```
src/self/
  body.ts                 birthBody(), soften() — pure, deterministic
  body.test.ts            Vitest unit tests for body.ts
  channel.ts              createChannel() — sets stimulus.at = performance.now()
  express.ts              createExpression(canvas, membrane) — browser renderer; defaults rng = Math.random
  field.ts                createField(), resizeField(), advanceField() — pure, deterministic
  germ.ts                 germinate(canvas) — browser entry using createSelfState() + createPulse() + createExpression()
  membrane.ts             createMembrane() — pure
  pulse.ts                createPulse({ state, rng?, onFrame }) — rAF loop delegating to step(state, rawDt, rng)
  step.ts                 createSelfState(), step(state, dt, rng = Math.random) — pure Node-safe tick
  step.test.ts            Vitest Node unit tests for createSelfState() and step()
  trace.ts                createTrace() — sets entry.at = performance.now()
  types.ts                Stimulus, TraceEntry, Body, Field, PulseContext (with rng: () => number), Tendency
  tendencies/breath.ts    breathTendency() — sets attachedAt: performance.now()
  tendencies/echo.ts      echoTendency() — sets attachedAt: performance.now() on both echo-seed and spawned echo
```

## Target state

```
src/self/
  rng.ts                  createRng(seed) — dependency-free, deterministic PRNG returning [0, 1) floats, with inspectable/restorable internal state for P1-4
  rng.test.ts             Vitest tests verifying determinism, seed sensitivity, [0, 1) bounds, and reproducible multi-step Ray runs
  channel.ts              createChannel(now?: () => number) — injectable clock (defaults to performance.now)
  trace.ts                createTrace(now?: () => number) — injectable clock (defaults to performance.now)
  tendencies/breath.ts    breathTendency(attachedAt?: number) — defaults to 0 or simulation clock when created via createSelfState()
  tendencies/echo.ts      echoTendency(attachedAt?: number) — uses ctx.field.time when spawning "echo" instead of wall-clock performance.now()
  step.ts                 createSelfState(opts?: { width?: number; height?: number; seed?: number | string }) wires channel/trace/tendencies to simulation clock (state.clock) and optional seeded rng
```

## Steps

1. Create `src/self/rng.ts` with a small, dependency-free, cross-engine deterministic PRNG (e.g. Mulberry32 with a deterministic 32-bit hash for string seeds):
   - Export `Rng` (`() => number`) and `SeededRng` (`Rng & { getState: () => number }`) so callers can pass it directly to `step(state, dt, rng)` while P1-4 can later serialize and restore its integer state.
   - Export `createRng(seed: number | string): SeededRng` and `restoreRng(state: number): SeededRng` (pure 32-bit unsigned integer arithmetic via `Math.imul` / `>>> 0`, returning numbers in `[0, 1)`).
2. Remove wall-clock non-determinism from simulation state:
   - Update `createChannel(now: () => number = () => performance.now())` in `src/self/channel.ts`.
   - Update `createTrace(now: () => number = () => performance.now())` in `src/self/trace.ts`.
   - Update `breathTendency(attachedAt = 0)` in `src/self/tendencies/breath.ts` and `echoTendency(attachedAt = 0)` in `src/self/tendencies/echo.ts` (and set the spawned `"echo"` tendency's `attachedAt: ctx.field.time`).
   - In `createSelfState` (`src/self/step.ts`), bind `channel` and `trace` clocks to `() => state.clock` (or a shared simulation clock getter), and support an optional `seed?: number | string` in `createSelfState` options (storing or exposing the created `rng` if useful, while keeping `step(state, dt, rng)` working with any explicit `rng` argument and keeping `Body` / section 2.1 type contracts unchanged).
3. Keep browser behaviour (`src/self/germ.ts`, `src/self/pulse.ts`, `src/self/express.ts`) unchanged.
4. Write `src/self/rng.test.ts` running in Node:
   - Same numeric seed produces the exact same sequence of 1,000 numbers; same string seed produces the exact same sequence; all outputs are finite and satisfy `0 <= x < 1`.
   - Different seeds produce different sequences.
   - `restoreRng(rng.getState())` continues with the exact same subsequent sequence as the original `rng`.
   - **End-to-end Ray determinism test:** two independent runs using `createSelfState({ width: 800, height: 600 })` + `createRng(seed)` (with an identical sequence of `"touch"` and `"signal"` stimuli over e.g. 240 steps, plus a test tendency that consumes `ctx.rng()`) yield deep-equal `body`, `field`, `clock`, `trace.list()`, and `membrane.list().map(({ id, attachedAt }) => ({ id, attachedAt }))`.
   - Two runs with different seeds and a tendency consuming `ctx.rng()` diverge.

## Acceptance (all must pass)

```bash
npm test           # body.test.ts + step.test.ts + rng.test.ts pass in Node
npm run build      # no type errors
npm run dev        # browser prototype still renders and responds identically
```

CI on the pull request must be green (prototype build + tests, golden render).

## Out of scope

- Full JSON `serialize` / `deserialize` of `SelfState` and tendency closures (that is **P1-4**).
- Headless PNG rendering of Ray (that is **P1-5**).
- Golden reference frames for Ray (that is **P1-7**).
- Changing any type contract in `docs/DEVELOPMENT.md` section 2.1.

## When done

- Tick **P1-3** in `docs/DEVELOPMENT.md`, set phase 1 progress to 3/7, add a line to section 8.
- Rewrite this file for **P1-4: state serialization (`serialize` / `deserialize` to JSON)**, with the same sections: why, current state, target state, steps, acceptance, out of scope, when done.
