# Next task: P4-5 — Kaggle alternative (`kaggle kernels push`)

> Any agent: kernel **source is in-repo**; finish with one real push using Kawe’s Kaggle API token. When fully done, rewrite this file for **P4-6**.

**Phase:** 4, Interaction engines  ·  **Depends on:** P4-4 — done; **Kaggle secrets (Kawe)** ·  **Size:** remaining = auth + push + status

## Why

ZeroGPU quota is thin. Kaggle is the documented fallback before «quiet day» (P4-7).

## Current state (scaffolding done — push missing)

```
kaggle/ray-cellgemma-fallback/   CPU stub kernel (+ optional GPU flag)
tools/push_kaggle_kernel.py      push helper (reads KAGGLE_USERNAME / KAGGLE_KEY)
docs/notes/kaggle-fallback.md    Persian status; Q-09 blocker
Q-09                             Kaggle secrets missing on this Cloud Agent env
```

## Remaining steps

1. Kawe: create Kaggle API token; save `KAGGLE_USERNAME` + `KAGGLE_KEY` as Cursor Runtime secrets for this environment (never paste in chat).
2. New agent run (existing runs may not see new secrets).
3. `pip install kaggle && python3 tools/push_kaggle_kernel.py`
4. Poll `kaggle kernels status <user>/ray-cellgemma-fallback`; paste status/link (no keys) into `docs/notes/kaggle-fallback.md`.
5. Tick **P4-5**, phase 4 → ۵/۷, section 8; rewrite NEXT for **P4-6** (parse → `GeneShift[]`).

## Acceptance

```bash
npm test
npm run build
test -f docs/notes/kaggle-fallback.md
# Plus evidence of one real kaggle kernels push
```

Do **not** tick without a real push. Do not invent run logs.

## Out of scope

- Production engine switch / quiet day (**P4-7**).
- GeneShift apply (**P4-6**).
