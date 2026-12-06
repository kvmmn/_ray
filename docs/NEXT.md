# Next task: P4-2 — CellGemma load experiment + timing note

> Any agent: this is the only task to do now. When it is done, follow step 5 of `AGENTS.md` and rewrite this file for the next unticked task (default **P4-3**: ZeroGPU Space with `respond`).

**Phase:** 4, Interaction engines  ·  **Depends on:** P4-1 (mock engine) — done  ·  **Size:** medium (docs + optional local script; no paid GPU)

## Why

Before wiring a live client (**P4-4**) or a Space (**P4-3**), we need a measured answer to Q-01: can `google/cellgemma-e4b` load and answer one perturbation within the free ZeroGPU day budget? The deliverable is a Persian note in `docs/notes/`, not production code.

## Current state

```
src/engines/types.ts     InteractionEngine + GeneShift contracts
src/engines/mock.ts      deterministic mock (tests)
docs/notes/cellgemma-vocab.md   gene vocab (P2-2)
docs/concept/05-interaction.md  artistic mapping note
Q-01 in DEVELOPMENT.md §7        still open
```

No live CellGemma call or timing report exists yet.

## Target state

```
docs/notes/cellgemma-load.md   Persian: load path tried, one predict, wall times, memory notes, verdict for Q-01
(optional) tools/ or scripts/  one-shot loader if something reproducible without secrets in git
```

## Steps

1. Read model card https://huggingface.co/google/cellgemma-e4b (input: cell sentence + perturbation; output: +/− gene ranks).
2. Attempt the lightest free path available in this environment (HF Inference / transformers / documented Colab snippet). If GPU/secrets are missing, document the blocked path clearly and still write expected steps + what was measured locally (CPU OOM? import time?).
3. One prediction only: a short gene list from vocab + a named perturbation (glossary-safe label, not a medical claim).
4. Record wall-clock load time, first-token / full response time, peak memory if observable.
5. Persian note answering: fit for 5-min/day ZeroGPU? quantize needed? open questions for P4-3.
6. Do **not** commit HF tokens. Do **not** implement the TypeScript client (that is P4-4).

## Acceptance

```bash
npm test
npm run build
# Note file exists and states measured or blocked timings honestly
test -f docs/notes/cellgemma-load.md
```

## Out of scope

- Deploying a Space (**P4-3**).
- TS client with retries (**P4-4**).
- Mapping model output → `GeneShift[]` (**P4-6**).

## When done

- Tick **P4-2**, update phase 4 progress (۲/۷), section 8 line; optionally mark Q-01 answered or partially answered.
- Rewrite this file for **P4-3: ZeroGPU Space with respond + GPU budget measurement**.
