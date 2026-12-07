# Next task: P7-1 — observer agent (Gemma / Gemini free tier)

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P7-2** (fact-check journal numbers) — next task of phase 7.

**Phase:** 7, Observer & journal  ·  **Depends on:** P6-9 (secrets audit) — done  ·  **Size:** medium

## Why

Each day needs a short written journal page from the Observer. Start with a free Gemma path via Gemini API (or a Space fallback), producing one page from a day’s archive events — no paid services without Kawe’s decision.

## Context

```
docs/architecture/03-observer-journal.md
docs/architecture/01-agents.md
docs/architecture/05-daily-life.md
docs/notes/secrets-layout.md
docs/notes/secrets-audit.md
src/archive/          events JSONL from life days
life/journal/         destination for pages (on life branch)
Q-05 in DEVELOPMENT.md
```

Acceptance from DEVELOPMENT: one journal page from one day’s events.

## Steps

1. Sketch a minimal Observer client (`src/agents/observer/` or similar) that reads archive events for a date and calls Gemma via Gemini free tier when `GEMINI_API_KEY` is set; document Space fallback if used.
2. Emit one Markdown journal page (draft template ok; full template is **P7-3**). Do not commit real API keys.
3. Unit-test with a fixture / mock model so CI needs no secret; optional live smoke only when key present.
4. Persian note `docs/notes/observer.md`; tick **P7-1**, phase 7 → ۱/۵; rewrite NEXT for **P7-2**. Update Q-05 if you learn free-tier limits.

## Acceptance

```bash
npm test
npm run build
# Plus: one generated journal page from fixture events (mock ok in CI)
```

## Out of scope

- Hard fact-check of every number (**P7-2**).
- Final journal template polish (**P7-3**).
- Kawe’s own notes UI (**P7-4**).
- Auto-fallback journal without model (**P7-5**).
