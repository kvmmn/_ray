# Next task: P2-3 — initial inner strand (cell sentence for “Ray today”)

> Any agent: this is the only task to do now. When it is done, follow step 5 of `AGENTS.md` and rewrite this file for **P2-4** (see `docs/DEVELOPMENT.md` section 4, phase 2).

**Phase:** 2, Genome  ·  **Depends on:** P2-1 (types), P2-2 (vocab) — both done  ·  **Size:** medium

## Why

Ray’s inner strand is the ranked “cell sentence” that CellGemma will later edit. Phase 2 needs a concrete starting sentence: 100–200 real HGNC genes from the CellGemma vocabulary, chosen so they plausibly correspond to today’s living body (`birthBody()`), and documented so Kawe can confirm the cell-type proposal (open question **Q-06** in `docs/DEVELOPMENT.md` §7).

## Current state

```
src/genome/
  types.ts              InnerStrand = { genes: string[] }; createGenome / validateGenome
  vocab.ts              getGeneVocabulary(), isKnownGene(), unknownGenes()
  vocab.genes.txt       ~19 879 HGNC symbols from google/cellgemma-e4b tokenizer
  vocab.meta.json       source metadata
  distance.ts           (done) — not needed for this task
  epigenome.ts          (done) — not needed for this task
src/self/body.ts        birthBody(): vitality 0.62, warmth 0.48, tension 0.18,
                        curiosity 0.55, coherence 0.70, hue 28, scale 1, form[12]
docs/notes/cellgemma-vocab.md
docs/concept/06-genome.md
```

No committed initial cell sentence yet. Bridge mapping (P2-4) and outer NCA (P2-5) come after this.

## Target state

```
src/genome/
  initial-inner.ts           INITIAL_INNER_STRAND, INITIAL_CELL_PROFILE, helpers
  initial-inner.genes.txt    optional one-gene-per-line source (or embed in .ts)
  initial-inner.test.ts      length, uniqueness, vocab membership, profile metadata
docs/notes/
  initial-inner-strand.md    Persian note: proposed cell type, selection rationale,
                             how the ranking relates to today’s body (for Kawe / Q-06)
src/genome/index.ts          re-exports the initial-inner public API
```

## Steps

1. **Propose a real cell baseline (answers Q-06 as a proposal, not a final decree):**
   - Pick one concrete, named cell type / state that fits Ray-today’s soft, warm, moderately vital, low-tension profile (e.g. a resting / mildly active stromal or immune-adjacent profile — document the choice and a public reference such as a Human Cell Atlas / PanglaoDB / CellMarker-style citation).
   - Do **not** invent gene symbols. Every gene must pass `isKnownGene` / appear in `vocab.genes.txt`.
   - Keep glossary language in docs (no biological naming for *worlds*; genes themselves are real HGNC symbols and are allowed).

2. **Build the ranked sentence:**
   - Length strictly in **100–200** inclusive.
   - All genes unique; order = ranked activity (index `0` = strongest).
   - Prefer a stable, hand-curated core for the top ranks (program-relevant markers for proliferation / stress / motility / metabolism / apoptosis / differentiation) filled out with additional known genes from the same profile so the length band is met.
   - Export `INITIAL_INNER_STRAND: InnerStrand` (and optionally `createInitialInnerStrand(): InnerStrand` that returns a deep copy).

3. **Document for Kawe** in `docs/notes/initial-inner-strand.md` (Persian, `<div dir="rtl">`):
   - Proposed cell type / state and why it matches today’s body numbers.
   - Source references for the gene set.
   - How ranking was chosen (what “top genes” mean here).
   - Explicit note that Kawe confirms or rejects this proposal (Q-06).

4. **Tests** in `src/genome/initial-inner.test.ts`:
   - `genes.length` ∈ [100, 200].
   - No duplicates.
   - `unknownGenes(genes)` is `[]`.
   - Deep copy helper (if provided) does not share the array reference.
   - Profile metadata (cell type id string) is present and stable.

5. Re-export from `src/genome/index.ts` without breaking existing distance / epigenome / vocab exports.

6. Do **not** implement the Bridge yet (that is **P2-4**). Do not change section 2.1 contracts.

## Acceptance (all must pass)

```bash
npm test           # includes src/genome/initial-inner.test.ts
npm run build      # tsc + vite build clean
```

CI on the pull request must be green (prototype build + tests, golden render).

Manual: Kawe can read `docs/notes/initial-inner-strand.md` and confirm or reject the cell-type proposal (Q-06).

## Out of scope

- Bridge mapping gene programs → body traits (**P2-4**).
- Outer strand NCA (**P2-5**).
- Calling CellGemma / Hugging Face (**P4-x**).
- Changing `Body` or other section 2.1 contracts.

## When done

- Tick **P2-3** in `docs/DEVELOPMENT.md`, set phase 2 progress to **۵/۸**, add a line to section 8.
- If Kawe has not yet confirmed the cell type, leave **Q-06** open but note the proposal path in section 7 / the note file.
- Rewrite this file for **P2-4: Bridge mapping six gene programs to body traits**, with the same sections: why, current state, target state, steps, acceptance, out of scope, when done.
