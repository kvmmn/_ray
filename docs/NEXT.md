# Next task: P3-5 — niches (region division) on crimson-reef

> Any agent: this is the only task to do now. When it is done, follow step 5 of `AGENTS.md` and rewrite this file for **P3-6** (second test world).

**Phase:** 3, World & survey  ·  **Depends on:** P3-1, P3-2 — done  ·  **Size:** medium

## Why

Ray does not experience a Medium as one flat field. **Niches** are spatial regions (glossary: کُنام) that cluster signals / appearance so turn planning can say “this cove” vs “that ridge”. Phase 3 needs a deterministic niche partition of `crimson-reef` with tests.

## Current state

```
src/world/loader.ts              loadWorld("crimson-reef")
src/agents/surveyor/classic.ts   SignalMap / response fields
src/world/rules.ts               MediumRules (done)
worlds/crimson-reef/manifest.json  seams: west/east/horizon/foreground (hints, not niches yet)
```

No niche partition API yet. Do **not** invent biological region names — use glossary / poetic place labels if naming.

## Target state

```
src/world/
  niches.ts            partitionNiches(world, options?) → NicheMap
  niches.test.ts       crimson-reef has ≥2 niches; coverage; determinism; bounds
docs/notes/niches.md   Persian note: algorithm, id scheme, relation to seams/signals
src/world/index.ts     re-exports
```

## Steps

1. Define types: `Niche = { id: string; label?: string; x,y,width,height in [0,1] or polygon; dominantSignal?: SignalKind; strength?: number }` and `NicheMap = { mediumId; niches: Niche[]; ... }`.
2. Implement a classic CPU partition (e.g. coarse grid clustering on surveyor fields, or seam-guided rectangles + signal peaks). Must be deterministic and fast on crimson-reef.
3. Tests: load crimson-reef; ≥2 niches; niches stay in bounds; union roughly covers the Medium; same input → same output; no NaNs.
4. Persian note. No section 2.1 contract changes unless you add types only under `src/world/` (preferred).

## Acceptance

```bash
npm test
npm run build
```

CI green.

## Out of scope

- Second committed world (**P3-6**).
- Life-graph turn planner (**P5-x**).

## When done

- Tick **P3-5**, phase 3 → **۵/۶**, section 8 line.
- Rewrite this file for **P3-6: second test world (simple image)**.
