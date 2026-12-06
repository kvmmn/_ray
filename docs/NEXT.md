# Next task: P4-3 — ZeroGPU Space timings (token injection remaining)

> Any agent: this is the only task to do now. Space **URL is known**; finish by calling it with `HF_TOKEN` and writing real timings. When fully done, follow step 5 of `AGENTS.md` and rewrite this file for **P4-4**.

**Phase:** 4, Interaction engines  ·  **Depends on:** P4-2 — done; **`HF_TOKEN` on this Cursor env (Kawe)** ·  **Size:** inject token + one timed cold/warm call

## Why

P4-2 proved ~15.6 GB fits ZeroGPU without quantize. Wall-clock generate still blocks Q-01. The Gradio Space is deployed; this env still cannot authenticate to call it.

## Current state

```
Space id / URL (Kawe):
  kvmmn/CELLGEMMA_SPACE
  https://huggingface.co/spaces/kvmmn/CELLGEMMA_SPACE

spaces/cellgemma-ray/          Source scaffold (in-repo)
tools/call_cellgemma_space.py  Client; needs CELLGEMMA_SPACE + HF_TOKEN
docs/notes/cellgemma-space.md  URL recorded; wall_sec table empty
docs/notes/secrets-layout.md   Where secrets live

Probe (2026-12-06, this Cloud Agent):
  HF_TOKEN / HUGGING_FACE_HUB_TOKEN = unset
  CELLGEMMA_SPACE Cursor secret = unset (session can export the known URL)
  Unauthenticated HTTP / space_info = 401 (likely private)
  No cold/warm timings yet → P4-3 unticked
```

## Remaining steps

1. Kawe: put **`HF_TOKEN`** in **Cursor Runtime secrets for this Cloud Agent environment** (dashboard secrets — not chat, not only GitHub/Vercel/HF Space). Optional but useful: `CELLGEMMA_SPACE=https://huggingface.co/spaces/kvmmn/CELLGEMMA_SPACE`.
2. Start a **new** Cloud Agent on `_ray` (existing runs do not pick up newly added secrets).
3. In that agent: `export CELLGEMMA_SPACE=https://huggingface.co/spaces/kvmmn/CELLGEMMA_SPACE` if not already in env; `pip install gradio_client` if needed; run cold then warm:
   ```bash
   python3 tools/call_cellgemma_space.py
   python3 tools/call_cellgemma_space.py
   ```
4. Fill real numbers into `docs/notes/cellgemma-space.md` (cold/warm `wall_sec`, GPU-sec estimate, contacts/day under 5 minutes).
5. Tick **P4-3**, phase 4 → ۳/۷, section 8 line; update Q-01 / Q-08 if budget is answerable.
6. Rewrite this file for **P4-4: TypeScript CellGemma client with retry + timeout**.

## Acceptance

```bash
npm test
npm run build
test -f docs/notes/cellgemma-space.md
# Plus: one successful Space respond with recorded wall_sec in the note
python3 tools/call_cellgemma_space.py   # requires CELLGEMMA_SPACE + HF_TOKEN
```

## Out of scope

- TS client (**P4-4**), Kaggle (**P4-5**), `GeneShift` parsing (**P4-6**).

## If still blocked

Do not tick P4-3. Keep §7 blockers updated; do not invent timings.

**Current blocker (2026-12-06):** Space URL is known (`kvmmn/CELLGEMMA_SPACE`) but this Cloud Agent env still has no `HF_TOKEN` / `HUGGING_FACE_HUB_TOKEN`. Unauthenticated probe returns 401. Kawe must inject `HF_TOKEN` on **this** env's Runtime secrets and start a **new** agent. Never paste tokens in chat.
