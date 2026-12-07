# Next task: P6-1 — `life` branch layout

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P6-2** (`life.yml` daily schedule) — next task of phase 6.

**Phase:** 6, Daily automation  ·  **Depends on:** P5-8 (30-day mock sim) — done  ·  **Size:** small

## Why

Daily life memory (checkpoints, journal, frames, events) lives on a dedicated `life` branch — versioned, free, one commit per day. Phase 6 Actions will push there; this task creates the empty layout + docs so later tasks have a stable path.

## Context

```
docs/architecture/04-code-layout.md   life branch described
docs/architecture/05-daily-life.md    memory on life branch
src/nest/checkpointer.ts              LIFE_CHECKPOINT_RELPATH = state/life-checkpoints.sqlite
docs/notes/checkpointer.md            points at P6-1 for the real path
```

Acceptance from DEVELOPMENT: document + first commit on the `life` branch with folder structure.

## Steps

1. Create (or checkout orphan / long-lived) branch named `life` if it does not exist on the remote. Do **not** replace `main` content with life memory — the branch holds only life artifacts.
2. On `life`, add the folder layout with `.gitkeep` (or README stubs) so empty dirs are tracked:
   - `state/` — checkpoints (`life-checkpoints.sqlite` appears later; keep path aligned with `LIFE_CHECKPOINT_RELPATH`)
   - `journal/` — observer pages
   - `frames/` — daily stills
   - `events/` — JSONL / lineage dumps from the archivist
3. Add a short Persian note `docs/notes/life-branch.md` on **`main`** (this PR) explaining the layout, that `life` is separate from code, and how Actions will commit there (P6-2+). Link `LIFE_CHECKPOINT_RELPATH`.
4. If creating `life` requires a separate push of that branch with only the folder scaffold, do that; keep the code/docs PR on the usual `cursor/…` feature branch against `main`.
5. Tick **P6-1**, phase 6 → ۱/۹, section 8; rewrite NEXT for **P6-2**.

## Acceptance

```bash
# On main feature branch:
npm test
npm run build
# life branch exists remotely with state/, journal/, frames/, events/
git ls-tree -r --name-only origin/life | head
```

## Out of scope

- `life.yml` schedule (**P6-2**).
- Daily render / video (**P6-3**, **P6-4**).
- Writing real checkpoints into `life` from CI yet.
