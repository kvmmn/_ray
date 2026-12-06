# Next task: P2-5 — small CPU NCA outer strand seeded to today’s form

> Any agent: this is the only task to do now. When it is done, follow step 5 of `AGENTS.md` and rewrite this file for **P2-8** (outer mutation/selection) **or** the next unticked Phase 2/3 task if P2-8 should wait — prefer **P2-8** only after P2-5 lands; if Phase 3 gaps are prioritized by Kawe, say so in the PR. Default next after P2-5: **P2-8**.

**Phase:** 2, Genome  ·  **Depends on:** P2-1 (`OuterStrand` type) — done  ·  **Size:** medium

## Why

Ray’s visible shape (`body.form` — 12 harmonics) must eventually come from the **outer strand**: a small neural cellular automaton (NCA) on CPU. Phase 2 needs a deterministic TypeScript NCA whose seed pattern + parameters settle into a stable pattern that matches today’s form (within a clear error), so later mutation/selection (P2-8) can reshape the body without a GPU.

## Current state

```
src/genome/types.ts        OuterStrand = { nca: Float32Array; seed: Uint8Array; shape: [number, number] }
src/self/body.ts           birthBody().form — length 12 harmonic radii
src/genome/bridge.ts       (done) — inner strand → traits; does not touch form
src/self/express.ts / snapshot.ts   render form visually; do not invent NCA here
```

No NCA implementation yet. `createGenome` already accepts an `outer` strand structurally.

## Target state

```
src/genome/
  nca.ts                   small CPU NCA: step, run, encode/decode OuterStrand helpers
  nca-initial.ts           INITIAL_OUTER_STRAND / createInitialOuterStrand() seeded to today’s form
  nca.test.ts              determinism, stability after N steps, form match budget, no NaNs
docs/notes/outer-nca.md    Persian note: architecture, grid size, channel count, form readout
src/genome/index.ts        re-exports
```

## Steps

1. Design a **tiny** CPU NCA (keep it free and fast for CI):
   - Suggested start: grid `shape` like `[16, 16]` or `[24, 24]`, few state channels (e.g. 4–8), `Float32Array` weights in `outer.nca`, binary or byte `seed` pattern in `outer.seed` with `seed.length >= rows * cols` (respect `validateGenome` invariants).
   - Pure functions only: `ncaStep(state, params) -> state`, `ncaRun(seed, params, steps) -> state`.
   - Deterministic; no `Math.random` unless injected RNG; no GPU / WASM requirement.

2. **Form readout:** map the settled NCA state to a length-12 `number[]` comparable to `birthBody().form` (e.g. radial ring samples / Fourier-ish bins). Document the readout in `docs/notes/outer-nca.md`.

3. **Initial outer strand:** choose seed + weights so after `N` steps (fixed, documented, e.g. 32–64) the readout matches `birthBody().form` with MAE **≤ 0.05** (or another budget you document and test). Export `createInitialOuterStrand()` / `INITIAL_OUTER_STRAND`.

4. Tests in `src/genome/nca.test.ts`:
   - Finite values only; identical inputs → identical outputs.
   - After `N` steps, pattern is stable enough (change between step `N` and `N+K` below a small epsilon).
   - Initial outer strand form MAE vs `birthBody().form` within budget.
   - `validateGenome` accepts a genome built with this outer strand + `createInitialInnerStrand()`.

5. Persian note `docs/notes/outer-nca.md`. Do not change section 2.1 contracts.

## Acceptance

```bash
npm test
npm run build
```

CI green (prototype + golden world render).

## Out of scope

- Mutation / selection across generations (**P2-8**).
- Bridging changes (**P2-4** done).
- CellGemma (**P4-x**).

## When done

- Tick **P2-5**, set phase 2 progress to **۷/۸**, section 8 line.
- Rewrite this file for **P2-8: outer-strand mutation and selection** (unless Kawe redirects).
