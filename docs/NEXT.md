# Next task: P7-4 — Kawe’s notes in the same journal

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P7-5** (auto journal when the model is missing) — next task of phase 7.

**Phase:** 7, Observer & journal  ·  **Depends on:** P7-3 (template) — done  ·  **Size:** small–medium

## Why

Kawe is also an Observer. His notes belong in the same daily page under `## یادداشت کاوه`, clearly tagged — not a separate diary. Support writing from repo (and later from the nest web UI).

## Context

```
docs/architecture/03-observer-journal.md
docs/notes/journal-template.md
src/agents/observer/page.ts
src/agents/observer/template.ts   KAWE_NOTES_PLACEHOLDER
life/journal/YYYY-MM-DD.md
```

Acceptance from DEVELOPMENT: from web and from repo (repo path first is enough if nest UI is not built yet — document the web path as follow-up to P8).

## Steps

1. Add a small helper / CLI to append or replace the Kawe notes section with a tagged block (e.g. author + timestamp).
2. Keep fact-check unaffected (notes must not rewrite the facts block).
3. Persian note `docs/notes/kawe-notes.md`; tick **P7-4**, phase 7 → ۴/۵; rewrite NEXT for **P7-5**.

## Acceptance

```bash
npm test
npm run build
# Plus: a journal page with a Kawe-tagged note section filled from the repo tooling
```

## Out of scope

- Full nest authenticated UI (**P8**).
- Model-less auto journal (**P7-5**).
