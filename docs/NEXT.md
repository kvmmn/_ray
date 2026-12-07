# Next task: P9-3 — Weekly contact sheet for Kawe

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P9-4** (Kawe score / reaction labels). Phase 9 is in progress (2/4 after P9-2).

**Phase:** 9, Monitoring  ·  **Depends on:** P9-2 (GPU metrics on Langfuse)  ·  **Size:** medium

## Why

Kawe needs one real weekly sheet: how many Contacts, quiet days, GPU seconds, deaths, worlds — without opening Langfuse or digging JSONL. The sheet is the human-facing digest; Langfuse stays the machine trace.

## Context

```
docs/architecture/03-observer-journal.md
docs/architecture/05-daily-life.md
docs/notes/langfuse.md
docs/notes/run-day.md
life/                                  # journal + frames when present
src/archive/
src/nest/contact-metrics.ts
scripts/
```

Acceptance from DEVELOPMENT: one real sheet.

## Steps

1. Define a weekly contact-sheet format (Markdown, Persian-friendly for Kawe) summarizing Contacts, quiet reasons, GPU reserve seconds, deaths, media links if any.
2. Implement a script/CLI that builds the sheet from archive / life artifacts for a given week (or last 7 days); fixture-friendly for CI.
3. Document where the sheet lives (e.g. `life/sheets/` or notes) and how Kawe regenerates it.
4. Tick **P9-3**, phase 9 → ۳/۴; rewrite NEXT for **P9-4**.

## Acceptance

```bash
npm test
npm run build
# Plus: generate one sample weekly sheet checked into docs or life fixture
```

## Out of scope

- Kawe score/reaction labels (P9-4).
- Changing Langfuse schemas beyond what P9-2 already records.
