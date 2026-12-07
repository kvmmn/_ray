# Next task: P7-2 — fact-check journal numbers against the archive

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P7-3** (journal page template) — next task of phase 7.

**Phase:** 7, Observer & journal  ·  **Depends on:** P7-1 (observer) — done  ·  **Size:** small–medium

## Why

The Observer must not invent counts. Every number in a journal page (contacts, deaths, gene shifts, …) has to match the day’s archive events. Reject or flag pages that drift.

## Context

```
docs/architecture/03-observer-journal.md
docs/architecture/07-quality.md
docs/notes/observer.md
src/agents/observer/   DayBrief + page facts block
src/archive/types.ts
```

Acceptance from DEVELOPMENT: test with a deliberately wrong text.

## Steps

1. Add a pure checker: given Markdown (or structured facts) + `DayBrief` / events, verify listed numbers.
2. Unit-test: good page passes; page with wrong `deaths` / `contacts` fails.
3. Optional CLI flag or `npm run` helper to validate a written page.
4. Persian note update or `docs/notes/journal-factcheck.md`; tick **P7-2**, phase 7 → ۲/۵; rewrite NEXT for **P7-3**.

## Acceptance

```bash
npm test
npm run build
# Plus: failing fixture with intentional wrong numbers
```

## Out of scope

- Final journal template layout (**P7-3**).
- Kawe notes UI (**P7-4**).
- Model-less auto journal (**P7-5**).
