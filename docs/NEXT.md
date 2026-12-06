# Next task: P3-4 — auto-effect rules from manifest forces / image stats

> Any agent: this is the only task to do now. When it is done, follow step 5 of `AGENTS.md` and rewrite this file for **P3-5** (niches on crimson-reef).

**Phase:** 3, World & survey  ·  **Depends on:** P3-1 (loader), P3-2 (signals) — done  ·  **Size:** medium

## Why

When Ray enters a Medium, the system must turn world data into `MediumRules` / `Perturbation`s (section 2.1) without Kawe writing every mapping by hand. Model worlds expose normalized forces in `manifest.json`; image worlds need stats from `surface.png`. Kawe’s `medium.json` → `rules.overrides` must always win.

## Current state

```
src/world/loader.ts          loadWorld(), LoadedWorld { medium, surface, manifest }
src/world/types.ts           WorldForces, MediumRulesConfig.overrides
src/agents/types.ts          SignalKind, Perturbation, MediumRules
src/agents/surveyor/         classic scanner → SignalMap
worlds/crimson-reef/         kind: "model", manifest.forces, rules.overrides: {}
```

No auto rule builder yet.

## Target state

```
src/world/
  rules.ts                 buildMediumRules(world, options?) → MediumRules
  rules.test.ts            crimson-reef from forces; image-world from surface stats;
                           overrides win; deterministic
docs/notes/medium-rules.md Persian note: force→perturbation map, image stats, override merge
src/world/index.ts         re-exports
```

## Steps

1. For `kind: "model"` with a manifest: map `WorldForces` (`vitality`, `warmth`, `tension`, `erosion`, `coherence`) into `MediumRules` keyed by `SignalKind` with clear, documented `Perturbation.name` + `intensity` in `[0, 1]` (e.g. high tension → stronger `"sharp-edge"` / stress-like perturbation).
2. For `kind: "image"` (or model without forces): derive intensities from surface stats (mean warmth/chroma, edge energy, calm fraction — may reuse surveyor grids or lightweight reductions on `WorldSurface`).
3. Apply `medium.rules.overrides` last (Kawe wins). Support overriding by `SignalKind` and/or perturbation fields; ignore unknown keys safely or error clearly — document the choice.
4. If `medium.rules.auto === false`, return only overrides (no auto fill) or empty+overrides — document and test.
5. Vitest: load `crimson-reef`; build rules; assert deterministic keys/intensities; temp image world without manifest; override changes intensity; `auto: false` behavior.
6. Persian note. No section 2.1 contract changes. Glossary names only for worlds.

## Acceptance

```bash
npm test
npm run build
```

CI green.

## Out of scope

- Niches (**P3-5**), second test world (**P3-6**), CellGemma (**P4-x**).

## When done

- Tick **P3-4**, phase 3 → **۴/۶**, section 8 line.
- Rewrite this file for **P3-5: niches (region division) on crimson-reef**.
