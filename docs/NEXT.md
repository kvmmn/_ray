# Next task: P4-3 — ZeroGPU Space with `respond` + GPU budget measurement

> Any agent: this is the only task to do now. When it is done, follow step 5 of `AGENTS.md` and rewrite this file for the next unticked task (default **P4-4**: TypeScript CellGemma client with retries/timeouts).

**Phase:** 4, Interaction engines  ·  **Depends on:** P4-2 (load note) — done  ·  **Size:** medium (Space + local call script; needs Kawe HF account / secrets)

## Why

P4-2 showed weights (~15.6 GB) fit ZeroGPU’s 48 GB without quantization, but could not measure wall-clock generate time (no CUDA / no HF token on the agent VM). A personal Hugging Face Space with ZeroGPU must expose one `respond` entrypoint and record GPU seconds per request against the 5-minute/day free budget (Q-01 timing half).

## Current state

```
docs/notes/cellgemma-load.md   memory verdict + blocked local generate
tools/cellgemma_probe.py       tokenizer / Hub probe (no full weights)
src/engines/mock.ts            InteractionEngine mock only
Q-01                           half-answered (memory yes; timing open)
Q-02                           HF account age — still open (ask Kawe)
```

## Target state

```
spaces/cellgemma-ray/   or docs pointing at the Space URL Kawe owns
  app.py / README       ZeroGPU Space: load CellGemma once, respond(genes, perturbation) -> +/- gene ranks
tools/call_cellgemma_space.py   local script that hits the Space and prints timings
docs/notes/cellgemma-space.md   Persian: URL, cold/warm times, GPU-sec/request, daily budget estimate
```

## Steps

1. Confirm Q-02 with Kawe if needed (HF account ≥ 30 days for ZeroGPU). Token only in GitHub Secrets / HF Space secrets — never commit.
2. Create (or document) a Gradio/FastAPI Space on ZeroGPU that:
   - loads `google/cellgemma-e4b` once (bf16, `device_map="auto"`),
   - accepts ranked gene list + perturbation text (artistic labels OK; keep card prompt template),
   - returns ranked `+GENE` / `-GENE` text (Stage 1 only is enough),
   - logs wall time and `@spaces.GPU` duration when available.
3. Call it once from `tools/call_cellgemma_space.py` (env `HF_TOKEN` / Space URL).
4. Persian note: cold load, warm respond, GPU seconds, how many contacts fit in 5 minutes.
5. Do **not** build the production TypeScript client (**P4-4**). Do not map to `GeneShift[]` yet (**P4-6**).

## Acceptance

```bash
npm test
npm run build
test -f docs/notes/cellgemma-space.md
# Space reachable with one successful respond (document if Kawe must deploy)
```

If the agent cannot deploy the Space (missing HF credentials), write the Space source under the repo, document the blocked deploy, and leave deploy to Kawe — still tick only when a real timing note exists **or** stop and put the blocker under DEVELOPMENT.md §7.

## Out of scope

- TS client retries (**P4-4**).
- Kaggle fallback (**P4-5**).
- `GeneShift` parsing (**P4-6**).

## When done

- Tick **P4-3**, phase 4 → ۳/۷, section 8 line; update Q-01 if timings answer the day budget.
- Rewrite this file for **P4-4: TypeScript CellGemma client with retry + timeout**.
