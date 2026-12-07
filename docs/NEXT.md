# Next task: P6-3 — daily world + Ray render

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P6-4** (short ffmpeg video) — next task of phase 6.

**Phase:** 6, Daily automation  ·  **Depends on:** P6-2 (`life.yml`) — done  ·  **Size:** medium

## Why

Each wake should leave a still of today’s Medium with Ray expressed on it, committed under `life/frames/`. That image is what the nest and the daily note will show.

## Context

```
.github/workflows/life.yml     mock day already writes events/ + state/
docs/notes/life-yml.md
docs/notes/life-branch.md      frames/ reserved
engine/ + tools/render.py      world SDF render
src/self/express.ts / png      Ray visual
worlds/<id>/                   medium + surface
docs/architecture/05-daily-life.md
```

Acceptance from DEVELOPMENT: a day image exists.

## Steps

1. Add a small render step (script or TS+Python) that, given `mediumId` from the day’s LifeState (or archive), renders the world surface with current forces and composites Ray’s body/expression.
2. Wire it into `life.yml` after `npm run day` (or as part of an expanded day runner). Write PNG under `life/frames/` (stable name e.g. `YYYY-MM-DD.png` plus optional `latest.png`).
3. Keep CI/local path runnable without GPU; use existing engine golden path / `tools/render.py`.
4. Persian note `docs/notes/daily-render.md`; tick **P6-3**, phase 6 → ۳/۹, section 8; rewrite NEXT for **P6-4**.

## Acceptance

```bash
npm test
npm run build
# life.yml (or local script) produces a non-empty PNG under frames/
python3 tools/check_golden.py   # if engine touched; update golden only if intentional
```

## Out of scope

- ffmpeg multi-second video (**P6-4**).
- Quality gates (**P6-5**).
- Observer journal text (**P7**).
