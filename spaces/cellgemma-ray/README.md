---
title: CellGemma Ray
emoji: 🧬
colorFrom: red
colorTo: gray
sdk: gradio
sdk_version: 5.9.1
app_file: app.py
pinned: false
license: apache-2.0
short_description: Stage-1 CellGemma respond for Ray (ZeroGPU)
---

# CellGemma Ray (ZeroGPU)

Private/personal Space for the Ray artwork: Stage-1 `google/cellgemma-e4b` only
(`+/-GENE` ranks). No ExpressionDecoder. Deployed by Kawe with **ZeroGPU** hardware.

## Deploy (Kawe)

1. Create a Space from this folder (`spaces/cellgemma-ray/`) under your HF account.
2. Hardware: **ZeroGPU** (needs account ≥ 30 days + verified email — Q-02).
3. Optional secret: none required for public model weights (model is not gated).
4. After first successful warm `respond`, paste timings into `docs/notes/cellgemma-space.md`.

## API

Gradio endpoint `respond`:

| Input | Meaning |
| --- | --- |
| `genes` | Space-separated ranked baseline genes (`Source`) |
| `perturbation` | Free-text perturbation block (artistic labels OK) |
| `mean_global` | Optional ranked mean-shift genes; empty → copy of `genes` |
| `max_new_tokens` | Default 256 (card allows up to 8192; keep small for quota) |
| (decorator) | `@spaces.GPU(duration=60)` — ZeroGPU daily quota counts this reservation |
| `temperature` | Default 0.7 |

Output JSON string: `{ text, wall_sec, gpu_duration_budget_sec, n_prompt_tokens }`.

Call from the repo (values from **Cursor Secrets** / local env — never commit; see `docs/notes/secrets-layout.md`):

```bash
# HF_TOKEN and CELLGEMMA_SPACE must already be in the environment
python3 tools/call_cellgemma_space.py
```
