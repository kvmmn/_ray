# Next task: P1-2 — pure `step(state, dt, rng)` without `window` or `canvas`

> Any agent: this is the only task to do now. When it is done, follow step 5 of `AGENTS.md` and rewrite this file for **P1-3** (see `docs/DEVELOPMENT.md` section 4, phase 1).

**Phase:** 1, Ray itself  ·  **Depends on:** P1-1 (done)  ·  **Size:** small–medium, about 1–2 hours

## Why

Ray will run daily inside GitHub Actions on Node without a browser. Right now, the simulation tick lives inside `src/self/pulse.ts`'s `requestAnimationFrame` callback and is wired up only inside `germinate(canvas)` in `src/self/germ.ts`. Separating a pure `step(state, dt, rng)` function from rendering lets Ray live in Node, enables deterministic replay (P1-3), serialization (P1-4), and headless snapshots (P1-5), while keeping the browser prototype behaving identically.

## Current state

```
src/self/
  body.ts                 birthBody(), soften() — pure, no DOM
  body.test.ts            Vitest unit tests for body.ts
  channel.ts              createChannel() — uses performance.now()
  express.ts              createExpression(canvas, membrane) — uses HTMLCanvasElement, CanvasRenderingContext2D, window
  field.ts                createField(), resizeField(), advanceField() — pure, no DOM
  germ.ts                 germinate(canvas) — mixes state setup, canvas/window listeners, and pulse start
  membrane.ts             createMembrane() — pure, express() takes CanvasRenderingContext2D only when called
  pulse.ts                createPulse(...) — runs advanceField, body.age += dt, channel.drain(), membrane.pulse(ctx), onFrame inside requestAnimationFrame
  trace.ts                createTrace() — uses performance.now()
  types.ts                Stimulus, TraceEntry, Body, Field, PulseContext, Tendency
  tendencies/breath.ts    sense() + integrate() — pure math, uses performance.now() for attachedAt
  tendencies/echo.ts      sense() + regenerate() — spawns "echo" with integrate() + express(CanvasRenderingContext2D), uses performance.now()
```

## Target state

```
src/self/
  step.ts                 createSelfState(), step(state, dt, rng) — pure simulation tick, zero window/document/canvas/rAF usage
  step.test.ts            Vitest tests running in Node (no DOM) proving headless stepping works
  types.ts                PulseContext includes rng: () => number (Body contract unchanged!)
  pulse.ts                browser rAF loop delegates each tick to step(...) before calling onFrame(...)
  germ.ts                 uses createSelfState() + createPulse() + createExpression(); browser behaviour unchanged
```

## Steps

1. Add `rng: () => number` to `PulseContext` in `src/self/types.ts` (keep `Body` and every other contract in `docs/DEVELOPMENT.md` section 2.1 untouched).
2. Create `src/self/step.ts` with:
   - `SelfState` type holding `body`, `field`, `membrane`, `channel`, `trace`, and `clock` (total elapsed simulation time in seconds).
   - `createSelfState(opts?: { width?: number; height?: number }): SelfState` that initializes `birthBody()`, `createField(width, height)`, `createMembrane()`, `createChannel()`, `createTrace()`, attaches `breathTendency()` and `echoTendency()`, pushes the `"Ray germinates"` trace, and sets `clock = 0`.
   - `step(state: SelfState, dt: number, rng: () => number = Math.random): { dt: number; stimuli: Stimulus[] }` that:
     - clamps `dt` safely (same upper cap `Math.min(0.05, Math.max(0, dt))` as `pulse.ts`),
     - advances `state.clock += stepDt`, `advanceField(state.field, stepDt)`, and `state.body.age += stepDt`,
     - drains `const stimuli = state.channel.drain()`,
     - calls `state.membrane.pulse({ dt: stepDt, body: state.body, field: state.field, stimuli, rng, trace: ..., ask: ... })`,
     - never touches `window`, `document`, `requestAnimationFrame`, or `canvas`.
3. Update `src/self/pulse.ts` so `tick` delegates the simulation update to `step(...)` (accepting `rng?: () => number`, defaulting to `Math.random`) and then invokes `opts.onFrame(...)`.
4. Update `src/self/germ.ts` to build its living state via `createSelfState(...)` and pass it into `createPulse(...)`, keeping the returned `Ray` API and browser behaviour identical.
5. Write `src/self/step.test.ts` running in Node (Vitest's default `node` environment, verifying `typeof window === "undefined"`):
   - Runs `step(state, 1 / 60, rng)` for e.g. 120 steps without errors; verifies `body.age`, `field.time`, and `state.clock` advance by expected amounts.
   - Verifies all numeric `Body` fields remain finite and `vitality`, `warmth`, `tension`, `curiosity`, `coherence` remain within `[0, 1]`.
   - Sends `"touch"` and `"signal"` stimuli via `state.channel.send(...)` and verifies `step` drains them, updates `body` (e.g., `warmth` / `tension` / `hue` change), records trace entries, and can grow the `"echo"` tendency once curiosity and signal count thresholds are reached.
   - Verifies `rng` passed to `step` is forwarded to tendencies via `PulseContext.rng`.

## Acceptance (all must pass)

```bash
npm test           # body.test.ts + step.test.ts pass in Node without DOM
npm run build      # no type errors
npm run dev        # open the page: Ray breathes, responds to touch/signal, and traces identically to before
```

CI on the pull request must be green (prototype build + tests, golden render).

## Out of scope

- Seeded PRNG implementation and determinism test (that is **P1-3**).
- JSON `serialize` / `deserialize` of state and tendency internal closures (that is **P1-4**).
- Headless PNG rendering of Ray (that is **P1-5**).
- Changing the `Body` type contract in `docs/DEVELOPMENT.md` section 2.1.

## When done

- Tick **P1-2** in `docs/DEVELOPMENT.md`, set phase 1 progress to 2/7, add a line to section 8.
- Rewrite this file for **P1-3: seeded RNG for reproducible runs**, with the same sections: why, current state, target state, steps, acceptance, out of scope, when done.
