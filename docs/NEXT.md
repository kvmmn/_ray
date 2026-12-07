# Next task: P7-3 — journal page template

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P7-4** (Kawe’s notes in the journal) — next task of phase 7.

**Phase:** 7, Observer & journal  ·  **Depends on:** P7-2 (fact-check) — done  ·  **Size:** small

## Why

P7-1 shipped a draft Markdown shape. Lock a stable journal template (sections, headings, fact block) so daily pages stay consistent for readers and for fact-check / nest UI.

## Context

```
docs/architecture/03-observer-journal.md
docs/notes/observer.md
docs/notes/journal-factcheck.md
src/agents/observer/page.ts
```

Acceptance from DEVELOPMENT: document the template.

## Steps

1. Write Persian note `docs/notes/journal-template.md` defining required sections (title, summary, facts, kinds, highlights, footer).
2. Align `renderJournalMarkdown` with that template if anything drifts; keep fact-check keys stable.
3. Tick **P7-3**, phase 7 → ۳/۵; rewrite NEXT for **P7-4**.

## Acceptance

```bash
npm test
npm run build
# Doc exists and page renderer matches the documented sections
```

## Out of scope

- Kawe note tagging UI (**P7-4**).
- Model-less auto journal (**P7-5**).
- Wiring observe-day into `life.yml` (can be a later note / phase 7 follow-up).
