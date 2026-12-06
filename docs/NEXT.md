# Next task: P4-3 — ZeroGPU Space with `respond` + GPU budget measurement

> Any agent: this is the only task to do now. Space **source is already in-repo**; finish by deploying (Kawe) and writing real timings. When fully done, follow step 5 of `AGENTS.md` and rewrite this file for **P4-4**.

**Phase:** 4, Interaction engines  ·  **Depends on:** P4-2 — done; **HF account + deploy (Kawe)** ·  **Size:** remaining = deploy + one timed call

## Why

P4-2 proved ~15.6 GB fits ZeroGPU without quantize. Wall-clock generate still blocks Q-01. The Gradio Space app and call script are written; they must run on a real ZeroGPU Space owned by Kawe.

## Current state (scaffolding done — timings missing)

```
spaces/cellgemma-ray/app.py          Gradio + @spaces.GPU respond (Stage 1)
spaces/cellgemma-ray/requirements.txt
spaces/cellgemma-ray/README.md       Deploy instructions
tools/call_cellgemma_space.py        Client; needs CELLGEMMA_SPACE + HF_TOKEN
docs/notes/cellgemma-space.md        Blocked-deploy note (no wall_sec yet)
Q-02 / Q-08                          Account age + token/deploy blocker in DEVELOPMENT.md §7
```

## Remaining steps

1. Kawe: confirm Q-02 (HF account ≥ 30 days, verified email).
2. Create Space from `spaces/cellgemma-ray/` with **ZeroGPU** hardware.
3. Store `HF_TOKEN` (required) and `CELLGEMMA_SPACE` (after deploy) in **Cursor Secrets** — see `docs/notes/secrets-layout.md` (never chat-paste, never commit). Same names later go to GitHub Secrets for daily life; Vercel only when Nest needs them (P8-1).
4. Run `python3 tools/call_cellgemma_space.py` (cold then warm if possible).
5. Fill real numbers into `docs/notes/cellgemma-space.md` (URL, cold/warm `wall_sec`, GPU-sec estimate, contacts/day under 5 minutes).
6. Tick **P4-3**, phase 4 → ۳/۷, section 8 line; update Q-01 if budget is answerable.
7. Rewrite this file for **P4-4: TypeScript CellGemma client with retry + timeout**.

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

**Current blocker (2026-12-06):** Kawe said deploy/secrets steps were done, but this Cloud Agent env still has no `HF_TOKEN` / `HUGGING_FACE_HUB_TOKEN` / `CELLGEMMA_SPACE` (presence-checked only; values never printed). Public HF search for `cellgemma-ray` returned 0 Spaces. Setup-action re-requested. Do not invent timings; leave P4-3 unticked until cold+warm `respond` succeeds. Never paste tokens in chat.
