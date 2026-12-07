# Next task: P9-4 — Kawe score and reaction labels

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for the **first open task of phase 10** (P10-1 seven-day trial) — or the next unticked item if phase 9 still has gaps. Phase 9 ends after P9-4.

**Phase:** 9, Monitoring  ·  **Depends on:** P9-3 (weekly contact sheet)  ·  **Size:** medium

## Why

The weekly sheet asks Kawe for a short reaction. Those scores/notes must be stored as searchable labels so later tuning (and the observer) can find what Kawe liked or rejected — without a paid CRM.

## Context

```
docs/architecture/07-quality.md        # aesthetic review + Kawe reaction
docs/notes/weekly-sheet.md
docs/notes/kawe-notes.md
docs/fixtures/weekly-sheet/sheet.md
src/nest/weekly-sheet.ts
```

Acceptance from DEVELOPMENT: stored and searchable.

## Steps

1. Define a small schema for Kawe reactions on a weekly sheet (score + optional note + labels/tags); Persian-friendly, no secrets.
2. Implement write + read path (file under `life/sheets/` or beside the sheet; CLI or extend `kawe-note`) so a reaction is append-only and searchable (grep/test).
3. Document the format; add a fixture reaction next to the sample weekly sheet.
4. Tick **P9-4**, phase 9 → ۴/۴ (complete); rewrite NEXT for **P10-1**.

## Acceptance

```bash
npm test
npm run build
# Plus: store one sample Kawe reaction linked to the weekly sheet fixture; searchable in tests
```

## Out of scope

- Seven-day formal birth trial (P10-1+).
- Paid analytics products.
