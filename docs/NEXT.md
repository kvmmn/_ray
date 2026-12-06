# Next task: P1-5 — headless PNG rendering of a Ray frame (`npm run snapshot`)

> Any agent: this is the only task to do now. When it is done, follow step 5 of `AGENTS.md` and rewrite this file for **P1-6** (see `docs/DEVELOPMENT.md` section 4, phase 1).

**Phase:** 1, Ray itself  ·  **Depends on:** P1-4 (done)  ·  **Size:** small–medium, about 1–2 hours

## Why

Ray must render its own body to PNG images in headless Node — both for golden visual regression testing in **P1-7** and for daily frames/videos in GitHub Actions (Phase 6) — without launching a browser. Right now, `src/self/express.ts` draws Ray onto a browser `HTMLCanvasElement` via `CanvasRenderingContext2D`, so Node cannot produce a PNG frame yet.

## Current state

```
src/self/
  body.ts                 birthBody(), soften() — pure, deterministic
  body.test.ts            Vitest unit tests for body.ts
  channel.ts              createChannel(now?, initialQueue?) with list() and drain()
  express.ts              createExpression(canvas, membrane) — browser Canvas2D renderer (clearField, drawRay, membrane.express)
  field.ts                createField(), resizeField(), advanceField() — pure, deterministic
  germ.ts                 germinate(canvas) — browser entry using createSelfState() + createPulse() + createExpression()
  membrane.ts             createMembrane() — Map<string, Tendency>
  pulse.ts                createPulse({ state, rng?, onFrame }) — rAF loop delegating to step(state, rawDt, rng)
  rng.ts                  createRng(seed), restoreRng(state) — deterministic Mulberry32 PRNG with getState(): number
  rng.test.ts             Vitest tests for PRNG determinism, state restore, and end-to-end Ray reproducibility
  serialize.ts            serialize(state) / deserialize(json) — versioned JSON state round-trip
  serialize.test.ts       Vitest tests for state round-tripping and uninterrupted run equivalence
  step.ts                 SelfState, createSelfState(), step() — pure headless tick
  step.test.ts            Vitest Node unit tests for createSelfState() and step()
  trace.ts                createTrace(now?, initialEntries?) — newest-first log with MAX_TRACE cap
  types.ts                Stimulus, TraceEntry, Body, Field, PulseContext, Tendency
  tendencies/breath.ts    breathTendency(options?) with getState()
  tendencies/echo.ts      echoTendency(options?) & echoChildTendency(attachedAt?) with getState()
```

## Target state

```
src/self/
  express.ts              exports shared drawFrame(ctx2d, membrane, frame) used by both browser createExpression() and headless Node renderer
  render.ts               renderFrameToPng(state, opts?) -> Buffer (PNG bytes) running in Node without DOM/browser
  render.test.ts          Vitest Node tests verifying PNG signature, dimensions, non-blank pixels, echo overlay, and determinism
  snapshot.ts             CLI entry point wired to `npm run snapshot` writing a PNG frame to disk
package.json              adds headless 2D canvas dependency (e.g. `@napi-rs/canvas`) and `snapshot` script
```

## Steps

1. Choose a lightweight, cross-platform headless Canvas 2D backend that works out of the box in Node 22 on both macOS and Ubuntu Linux CI without requiring system build toolchains:
   - Prefer `@napi-rs/canvas` (prebuilt Skia binaries for macOS + Linux, full standard Canvas 2D API including `createRadialGradient`, `quadraticCurveTo`, `hsla(...)`, `toBuffer("image/png")`).
   - Confirm `npm ci`, `npm test`, and `npm run build` succeed cleanly (and keep `vite build` browser-only — never import the Node-only canvas package from browser entry points `germ.ts`, `express.ts`, or `main.ts`).
2. Share the exact drawing routine between browser and headless Node without changing visual appearance or section 2.1 type contracts:
   - In `src/self/express.ts`, extract and export `drawFrame(ctx, membrane, frame)` (calling `clearField`, `drawRay`, and `membrane.express`) so `createExpression(canvas, membrane)` delegates to `drawFrame(...)` with zero browser behavior change.
   - Keep `CanvasRenderingContext2D` compatibility clean (avoid breaking `Tendency.express` signature).
3. Create `src/self/render.ts`:
   - Export `renderFrameToPng(state: SelfState, opts?: { width?: number; height?: number; dt?: number; stimuli?: Stimulus[] }): Buffer` (or `Uint8Array`):
     - Uses `opts.width` / `opts.height` defaulting to `Math.max(1, Math.round(state.field.width))` and `Math.max(1, Math.round(state.field.height))` (falling back to e.g. `512` if `< 2`).
     - Passes a `field` snapshot with matching `width`/`height` (without mutating the caller's `state.field` unexpectedly) into `drawFrame(...)`.
     - Returns a valid PNG `Buffer`.
4. Create `src/self/snapshot.ts` and wire `"snapshot"` in `package.json`:
   - `npm run snapshot` runs headless in Node (e.g. via `tsx` or Node's built-in TypeScript stripping in Node 22 — verify what works cleanly with `"type": "module"` and `tsconfig.json` without breaking `tsc && vite build`).
   - Supports sensible defaults (e.g. `width=512`, `height=512`, `seed=1`, `steps=60`, output path defaulting to `out/ray-snapshot.png` or `--out <path>`), plus optional `--state <json-file>` to render a saved `SerializedSelfState` directly.
   - Ensures parent directory of the output path is created (`fs.mkdirSync(..., { recursive: true })`) and prints the output path, dimensions, and byte size.
   - Add `out/` to `.gitignore` if generated locally so snapshots are not committed accidentally.
5. Write `src/self/render.test.ts` running in Node:
   - Renders a `createSelfState({ width: 256, height: 256, seed: 42 })` after stepping and asserts:
     - Output starts with the 8-byte PNG magic header (`89 50 4E 47 0D 0A 1A 0A`).
     - PNG IHDR width and height match the requested `256x256`.
     - Image is non-blank / non-uniform (contains multiple distinct colors / non-background pixels around Ray's position).
     - Rendering the same state twice produces byte-for-byte identical PNG output (deterministic).
     - Rendering a state after `"echo"` has spawned differs from a state without `"echo"` (proves `membrane.express` runs in headless mode).
6. Update `docs/DEVELOPMENT.md` section 5 if appropriate to document `npm run snapshot`.

## Acceptance (all must pass)

```bash
npm test             # body.test.ts + step.test.ts + rng.test.ts + serialize.test.ts + render.test.ts pass in Node
npm run build        # no type errors, Vite browser bundle builds cleanly without bundling Node canvas
npm run snapshot     # writes a valid, non-blank PNG image of Ray
npm run dev          # browser prototype still renders and responds identically
```

CI on the pull request must be green (prototype build + tests, golden render).

## Out of scope

- Expanding the full invariant / property test suite across all self modules (that is **P1-6**).
- Generating and checking golden reference frames for Ray (that is **P1-7**).
- Compositing Ray over a world render or encoding daily videos with `ffmpeg` (that is Phase 6).
- Changing any type contract in `docs/DEVELOPMENT.md` section 2.1.

## When done

- Tick **P1-5** in `docs/DEVELOPMENT.md`, set phase 1 progress to 5/7, add a line to section 8.
- Rewrite this file for **P1-6: Vitest test suite for body invariants, determinism, and serialization**, with the same sections: why, current state, target state, steps, acceptance, out of scope, when done.
