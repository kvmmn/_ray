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

1. Kawe: **re-create** Kaggle API token (`kaggle.json`). Prior secrets were present but API returned **401 Unauthorized** (likely wrong/truncated `key`).
2. Put only JSON fields into Runtime secrets: `KAGGLE_USERNAME` ← `username`, `KAGGLE_KEY` ← `key` (no whole-file paste).
3. New agent run (or «انجام شد»), then: `pip install kaggle && python3 tools/push_kaggle_kernel.py`
4. On success, record status/link in `docs/notes/kaggle-fallback.md` (no secrets).
5. Tick **P4-5**, phase 4 → ۵/۷, section 8; rewrite NEXT for **P4-6**.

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
