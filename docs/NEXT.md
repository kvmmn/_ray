# Next task: P6-5 — daily quality gates

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P6-6** (retries / quiet day fallbacks) — next task of phase 6.

**Phase:** 6, Daily automation  ·  **Depends on:** P6-4 (daily video) — done  ·  **Size:** medium

## Why

Nothing from a day should publish if the body, genome, still, or video fails the daily gate table. Bad output must be rejected with a clear reason; intentional broken fixtures prove the gate.

## Context

```
docs/architecture/07-quality.md   §۴ daily gates
docs/notes/daily-render.md
docs/notes/daily-video.md
src/render/daily-video.ts         duration + mean luma checks already
src/nest/ + src/genome/           body / gene / NCA invariants
.github/workflows/life.yml
```

Acceptance from DEVELOPMENT: bad output is not published; test with deliberate broken output.

## Steps

1. Implement a gate module (e.g. `src/nest/quality-gates.ts` or `src/render/quality-gates.ts`) covering the daily table rows that already have data: body unit intervals, gene vocab, outer NCA live ratio, still/video duration & non-black (reuse video helpers), optional genome-distance spike flag.
2. Return a structured pass/fail with reasons; on fail, `life.yml` should not commit publishable frames/video (or commit only a technical failure marker under `journal/` / `events/` — document the choice).
3. Unit tests: healthy fixture passes; deliberately black/short video or invalid body fails.
4. Persian note `docs/notes/quality-gates.md`; tick **P6-5**, phase 6 → ۵/۹, section 8; rewrite NEXT for **P6-6**.

## Acceptance

```bash
npm test
npm run build
```

## Out of scope

- GPU quiet-day path (**P6-6**).
- Notify Kawe (**P6-7**).
- Observer journal fact-check (**P7-2**).
