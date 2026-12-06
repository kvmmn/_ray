# Next task: P2-8 — outer-strand mutation and selection

> Any agent: this is the only task to do now. When it is done, follow step 5 of `AGENTS.md` and rewrite this file for the next unticked task (likely **P3-4** auto-effect rules — Phase 2 will then be complete).

**Phase:** 2, Genome  ·  **Depends on:** P2-5 (outer NCA) — done  ·  **Size:** medium

## Why

The outer NCA can hold today’s shape. Life needs **variation**: mutate NCA weights/seed across generations, keep candidates that stay in the gate “not empty, not exploding”, and show that after several generations the body form (and/or bridged traits if you wire them) has changed in a controlled way.

## Current state

```
src/genome/nca.ts            ncaStep, ncaRun, readoutForm, createStabilizingWeights
src/genome/nca-initial.ts    createInitialOuterStrand() — matches birthBody.form (MAE ≤ 0.05)
src/genome/distance.ts       outerStrandDistance / genomeDistance / isLargeGenomeChange
src/self/body.ts             birthBody().form
```

No mutator or selection loop yet.

## Target state

```
src/genome/
  nca-evolve.ts          mutateOuterStrand(outer, rng), selectOuterStrand(...), evolveOuter(...)
  nca-evolve.test.ts     after G generations form differs; rejects empty/exploded; deterministic with seeded rng
docs/notes/outer-nca-evolve.md   Persian note: mutation ops, fitness gate, generation count
```

## Steps

1. Define mutation operators on `OuterStrand` (pure, RNG-injected via `() => number` in `[0,1)` — reuse `src/self/rng.ts`):
   - Small Gaussian-like / uniform noise on a subset of `nca` weights (clipped to a safe range).
   - Occasional seed bit/byte flips or soft blob nudges.
2. Define a **fitness / gate** after `NCA_DEFAULT_STEPS`:
   - “Empty”: too little alive mass or form radii all near zero.
   - “Exploded”: alive mass fills the grid or form radii all near max.
   - Prefer candidates whose form MAE vs parent is moderate, or whose `outerStrandDistance` is above a small floor and below a chaos ceiling.
3. `evolveOuter(parent, generations, rng)` returns the last accepted child; assert across tests that form changed vs the initial outer strand while still passing the gate.
4. Persian note + exports from `src/genome/index.ts`.
5. Do not change section 2.1 contracts.

## Acceptance

```bash
npm test
npm run build
```

CI green.

## Out of scope

- CellGemma / inner-strand evolution via model (**P4-x**).
- Full life graph (**P5-x**).

## When done

- Tick **P2-8**, set phase 2 progress to **۸/۸** (Phase 2 complete), section 8 line.
- Rewrite this file for **P3-4: auto-effect rules from manifest forces / image stats**.
