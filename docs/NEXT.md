# Next task: P6-4 — short daily video (ffmpeg)

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P6-5** (daily quality gates) — next task of phase 6.

**Phase:** 6, Daily automation  ·  **Depends on:** P6-3 (daily still) — done  ·  **Size:** medium

## Why

A few seconds of motion (Ray on today’s Medium) is the daily artifact viewers and Kawe’s notification will link to. ffmpeg on Actions is free and already fits the Linux runner that builds the world engine.

## Context

```
.github/workflows/life.yml     day + daily-frame already run
docs/notes/daily-render.md
src/render/daily-frame.ts      still PNG
src/self/snapshot.ts           headless Ray frames
docs/architecture/05-daily-life.md
```

Acceptance from DEVELOPMENT: correct length, no black frames.

## Steps

1. Add a short video builder (e.g. `npm run daily-video` / `src/render/daily-video.ts`) that:
   - Takes today’s Medium + Ray state (or regenerates N soft-clock frames onto the world background).
   - Writes an image sequence then runs ffmpeg → a few seconds of mp4/webm under `life/frames/` (or `life/` video path documented in the note).
2. Wire into `life.yml` after daily-frame (install ffmpeg on the runner).
3. Assert duration ≈ target (e.g. 3–6s) and that average luma is above a black-frame threshold (unit test with a tiny fixture or ffprobe).
4. Persian note `docs/notes/daily-video.md`; tick **P6-4**, phase 6 → ۴/۹, section 8; rewrite NEXT for **P6-5**.

## Acceptance

```bash
npm test
npm run build
# local or Actions: non-black video of expected duration under life frames/
```

## Out of scope

- Quality gate publication block (**P6-5**).
- Observer narration (**P7**).
- Notify Kawe (**P6-7**).
