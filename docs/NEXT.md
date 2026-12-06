# Next task: P4-4 — TypeScript CellGemma client (retry + timeout)

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P4-5**.

**Phase:** 4, Interaction engines  ·  **Depends on:** P4-3 — done (live Space + timings)  ·  **Size:** one client module + unit tests (mock + optional live)

## Why

P4-3 proved the ZeroGPU Space answers `/respond` in ~15s wall. Ray’s life graph needs a TypeScript `InteractionEngine` that calls that Space with **timeout**, **retry**, and clean errors — without blocking the rest of the system when GPU is down.

## Context

```
Space:  kvmmn/CELLGEMMA_SPACE
URL:    https://huggingface.co/spaces/kvmmn/CELLGEMMA_SPACE
Client (Python timings): tools/call_cellgemma_space.py
Contract: src/engines/types.ts  (InteractionEngine, GeneShift, Perturbation)
Mock:     src/engines/mock.ts   (already satisfies the interface)
Notes:    docs/notes/cellgemma-space.md  (cold≈14.9s, warm≈13.2s)
Secrets:  HF_TOKEN (+ optional CELLGEMMA_SPACE) — Cursor Runtime secrets
```

`InteractionEngine.respond(genome, perturbation) → Promise<GeneShift[]>`.
GeneShift parsing from raw `+/-GENE` text is **P4-6** — for P4-4 either return empty shifts with a typed raw/debug field, or a minimal provisional parser behind a clear TODO; do not invent P4-6 scope.

## Steps

1. Add `src/engines/cellgemma.ts` (name may match repo style) implementing `InteractionEngine`:
   - Read `CELLGEMMA_SPACE` and `HF_TOKEN` / `HUGGING_FACE_HUB_TOKEN` from env (never hardcode).
   - Call the Gradio Space `/respond` (HTTP or a small JS Gradio client — prefer whatever is already light; no new paid deps).
   - **Timeout** (suggest default ~120–180s; configurable).
   - **Retry** with backoff on transient failures (network / 5xx / Space sleeping); cap retries (e.g. 2–3).
   - Surface clear errors when secrets/URL missing (fail fast in tests without live env).
2. Wire export from `src/engines/index.ts`; `kind: "cellgemma"`, `requiresGpu: true`.
3. Tests:
   - Unit tests with **mock fetch / mock transport** (retry fires, timeout rejects, happy path returns).
   - Optional live test gated on env (`CELLGEMMA_SPACE` + `HF_TOKEN`) — skip when unset; never print token.
4. Short note in `docs/notes/` or a subsection in `cellgemma-space.md`: how the TS client is configured.
5. Tick **P4-4**, phase 4 → ۴/۷, section 8 line; rewrite this file for **P4-5** (Kaggle alternative).

## Acceptance

```bash
npm test
npm run build
# Live (optional, when secrets present):
# CELLGEMMA_SPACE=https://huggingface.co/spaces/kvmmn/CELLGEMMA_SPACE npm test -- cellgemma
```

## Out of scope

- Full `GeneShift[]` parsing / apply (**P4-6**).
- Kaggle path (**P4-5**).
- Daily GPU budget / quiet day (**P4-7**).

## If blocked

If Gradio JS client is awkward, raw POST to the Space API with the same inputs as `tools/call_cellgemma_space.py` is fine. Do not paste secrets. Do not tick if retries/timeouts are untested.
