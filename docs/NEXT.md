# Next task: P4-6 — parse CellGemma output → `GeneShift[]` and apply to inner strand

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P4-7** (daily GPU budget + quiet day).

**Phase:** 4, Interaction engines  ·  **Depends on:** P4-4 (TS client + provisional parse) — done  ·  **Size:** medium

## Why

`createCellGemmaEngine` already returns a provisional `GeneShift[]`. P4-6 hardens parsing (vocab, ranks, JSON/`text` payloads) and **applies** shifts to `InnerStrand` so a Contact can change Ray’s genome deterministically.

## Context

```
src/engines/cellgemma.ts     provisionalParseGeneShifts (TODO → harden)
src/engines/types.ts         GeneShift { gene, direction, rank }
src/genome/types.ts          InnerStrand, createGenome, cloneGenome
src/genome/vocab.ts          isKnownGene
docs/notes/cellgemma-space.md  sample Stage-1 +/-GENE lines
```

**P4-5 (Kaggle) is deferred** by Kawe (2026-12-07): rely on Hugging Face ZeroGPU for now; Kaggle scaffold may remain in-repo unticked.

## Steps

1. Move/harden parser into something like `src/engines/gene-shifts.ts` (or genome module): accept raw Space JSON or plain `+/-GENE` text; validate genes via vocab; stable ranks; ignore junk tokens; dedupe.
2. `applyGeneShifts(inner | genome, shifts) → new InnerStrand/Genome`:
   - `direction: 1` moves/boosts gene toward front of the ranked sentence (document exact rule).
   - `direction: -1` pushes down / toward end (or removes only if policy says so — prefer reorder, keep length band if possible).
   - Pure function; do not mutate input; deterministic.
3. Wire CellGemma engine to use the hardened parser (remove “provisional” wording or keep alias).
4. Fixtures: save 1–2 real captured Stage-1 strings under e.g. `src/engines/fixtures/` (from notes / prior live runs — no secrets).
5. Tests: parse fixtures; apply shifts; round-trip determinism; unknown genes dropped or flagged.
6. Short Persian note `docs/notes/gene-shifts.md`.
7. Tick **P4-6**, phase 4 → ۵/۷ (P4-5 still unticked/deferred), section 8; rewrite NEXT for **P4-7**.

## Acceptance

```bash
npm test
npm run build
```

## Out of scope

- Kaggle (**P4-5** deferred).
- Daily GPU budget / quiet day (**P4-7**).
- Life graph wiring (**P5**).
