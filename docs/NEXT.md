# Next task: P4-5 — Kaggle alternative (`kaggle kernels push`)

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P4-6** (map model output → `GeneShift[]`).

**Phase:** 4, Interaction engines  ·  **Depends on:** P4-3/P4-4 (ZeroGPU Space + TS client) — done  ·  **Size:** medium (notebook/kernel + one real push; needs Kawe Kaggle account)

## Why

ZeroGPU free quota is ~5 GPU-minutes/day and can be exhausted. Architecture names Kaggle as the fallback when HF Space is down or out of budget (`docs/architecture/05-daily-life.md`). One real `kaggle kernels push` proves the path before wiring it into the daily life graph.

## Current state

```
src/engines/cellgemma.ts     live HF Space client (retry/timeout)
src/engines/mock.ts          offline engine
docs/notes/cellgemma-space.md
Q-01                         answered for ZeroGPU; Kaggle still unproven
```

No Kaggle kernel or push script exists yet.

## Target state

```
kaggle/ or notebooks/        kernel that loads CellGemma (or a thin stub if GPU quota blocks full load) and writes ranked +/-GENE
docs/notes/kaggle-fallback.md  Persian: how to push, auth (KAGGLE_USERNAME / KAGGLE_KEY in secrets only), one successful run log (no secrets)
optional tools/call_kaggle_kernel.py  or documented CLI steps
```

## Steps

1. Confirm Kawe has a Kaggle account and can create an API token (store as Cursor/GitHub secrets — never commit).
2. Add a minimal kernel (notebook or script) that either:
   - runs a real CellGemma-style predict on GPU if quota allows, **or**
   - documents a blocked GPU path and still completes one successful `kaggle kernels push` + status poll with a CPU stub that emits a fake `+/-GENE` line (honest note which path ran).
3. Persian note: push command, where outputs land, when daily life should fall back to Kaggle vs quiet day (points at P4-7).
4. Do **not** replace the TS HF client; this is an alternate backend path.
5. Tick **P4-5**, phase 4 → ۵/۷, section 8; rewrite NEXT for **P4-6**.

## Acceptance

```bash
npm test
npm run build
test -f docs/notes/kaggle-fallback.md
# Plus evidence of one real `kaggle kernels push` (link or log excerpt without secrets)
```

If Kaggle credentials are missing: write the kernel + note, put blocker in DEVELOPMENT.md §7, **do not tick** until one real push exists (same rule as P4-3 deploy).

## Out of scope

- Wiring Kaggle into `InteractionEngine` production switch (**later / P4-7 quiet day**).
- Full GeneShift apply (**P4-6**).

## When done

- Tick **P4-5**, update Q table if needed, rewrite this file for **P4-6: parse CellGemma output → GeneShift[] and apply to inner strand**.
