# Next task: P2-4 — Bridge mapping six gene programs to body traits

> Any agent: this is the only task to do now. When it is done, follow step 5 of `AGENTS.md` and rewrite this file for **P2-5** (see `docs/DEVELOPMENT.md` section 4, phase 2).

**Phase:** 2, Genome  ·  **Depends on:** P2-1 (types), P2-3 (initial inner strand) — both done  ·  **Size:** medium

## Why

Ray’s body today (`birthBody()`) is a handful of continuous traits. The inner strand is a ranked gene sentence. The **Bridge** is the dictionary that says which of the six gene programs (`proliferation`, `stress`, `motility`, `metabolism`, `apoptosis`, `differentiation`) influence which body traits, and how strongly — so the initial genome, read through the bridge, reproduces today’s body within a small error. Without it, CellGemma’s gene shifts cannot become body change.

## Current state

```
src/genome/
  types.ts                 GeneProgram, BodyTrait, Bridge = Record<GeneProgram, BodyTrait[]>
                           validateBridge(), GENE_PROGRAMS, BODY_TRAITS
  initial-inner.ts         INITIAL_INNER_STRAND (190 genes), INITIAL_CELL_PROFILE
  initial-inner.genes.txt  ranked HGNC sentence
  vocab.ts                 isKnownGene / unknownGenes
src/self/body.ts           birthBody(): vitality 0.62, warmth 0.48, tension 0.18,
                           curiosity 0.55, coherence 0.70, hue 28, scale 1
docs/notes/initial-inner-strand.md
docs/concept/06-genome.md
```

`Bridge` type exists; there is no default bridge table yet, and no function that scores an `InnerStrand` into body-trait targets.

## Target state

```
src/genome/
  bridge.ts                DEFAULT_BRIDGE, programScores(inner), bridgeBody(inner, bridge?)
                           → partial/numeric body trait map aligned with BodyTrait
  bridge.test.ts           default bridge covers all 6 programs; initial strand → body
                           within agreed error of birthBody() for the bridged traits
docs/notes/bridge.md       Persian note: mapping rationale and error budget
src/genome/index.ts        re-exports bridge API
```

## Steps

1. Define `DEFAULT_BRIDGE: Bridge` mapping each `GeneProgram` to one or more `BodyTrait`s (every program and every bridged trait used must be in `GENE_PROGRAMS` / `BODY_TRAITS`; validate with `validateBridge`).
2. Implement pure helpers in `src/genome/bridge.ts`:
   - Tag curated subsets of `INITIAL_INNER_STRAND` genes (or a transparent ranking heuristic) with program affinities — document the rule; do not call any paid API.
   - `programScores(inner: InnerStrand): Record<GeneProgram, number>` in `[0, 1]`.
   - `bridgeBody(inner, bridge = DEFAULT_BRIDGE): Record<BodyTrait, number>` producing targets for the bridged traits (at least `vitality`, `warmth`, `tension`, `curiosity`, `coherence`; include `hue` / `scale` only if the bridge maps them).
3. Acceptance target: for `createInitialInnerStrand()`, `bridgeBody(...)` matches `birthBody()` on each bridged unit trait with absolute error **≤ 0.08** (document the budget in `docs/notes/bridge.md`). If hue/scale are bridged, define and test explicit tolerances.
4. Tests in `src/genome/bridge.test.ts`: validateBridge(DEFAULT_BRIDGE); score bounds; initial-strand body error; mutating the top genes changes scores; no mutation of input strand.
5. Persian note `docs/notes/bridge.md` (`<div dir="rtl">`) explaining the mapping and error budget.
6. Do not implement outer NCA (**P2-5**). Do not change section 2.1 contracts.

## Acceptance (all must pass)

```bash
npm test
npm run build
```

CI green on the PR (prototype build + tests, golden render).

## Out of scope

- Outer strand NCA (**P2-5**).
- Outer mutation / selection (**P2-8**).
- Live CellGemma calls (**P4-x**).
- Changing `Body` / `Bridge` type shapes in section 2.1.

## When done

- Tick **P2-4** in `docs/DEVELOPMENT.md`, set phase 2 progress to **۶/۸**, add a section 8 line.
- Rewrite this file for **P2-5: small CPU NCA outer strand seeded to today’s form**, with the same sections.
