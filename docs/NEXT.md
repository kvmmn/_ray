# Next task: P7-5 — automatic journal when the model is missing

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P8-1** (Vercel nest project) — first task of phase 8.

**Phase:** 7, Observer & journal  ·  **Depends on:** P7-4 (Kawe notes) — done  ·  **Size:** small–medium

## Why

If Gemini/Gemma is down or `GEMINI_API_KEY` is unset, the day must still get a readable journal page from archive facts alone — then the model can enrich it later.

## Context

```
docs/architecture/05-daily-life.md   observer fallback
docs/notes/observer.md
docs/notes/kawe-notes.md
src/agents/observer/mock.ts
src/agents/observer/cli.ts
```

Acceptance from DEVELOPMENT: test without a model.

## Steps

1. Define an auto/fallback Observer path that builds the narrative only from `DayBrief` (extend mock or add `createAutoObserverModel`) and is selected when live model is unavailable.
2. Wire CLI default: no key → auto (or explicit `--auto`); keep `--mock` for tests.
3. Unit-test: page generated with no API key; factcheck still passes.
4. Persian note update; tick **P7-5**, phase 7 → ۵/۵ (done); rewrite NEXT for **P8-1**.

## Acceptance

```bash
npm test
npm run build
# Plus: observe-day without GEMINI_API_KEY yields a valid page
```

## Out of scope

- Nest on Vercel (**P8-1**).
- Live Gemini quota policy beyond documenting fallback.
