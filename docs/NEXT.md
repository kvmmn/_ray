# Next task: P10-2 — Kawe review of trial outputs

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P10-3** (wipe trial life branch / start day 1). Phase 10 is in progress (1/4 after P10-1).

**Phase:** 10, Formal birth  ·  **Depends on:** P10-1 (seven-day trial)  ·  **Size:** medium (mostly Kawe + light tooling)

## Why

The seven-day mock trial proves the loop. Kawe must look at the outputs (journal snippets, frames if any, trial report, weekly sheet / reactions) and confirm or request tuning before real day 1.

## Context

```
docs/notes/seven-day-trial.md
docs/fixtures/weekly-sheet/
docs/notes/kawe-reaction.md
docs/architecture/07-quality.md
tmp/trial-7d/ or CI artifact from P10-1
```

Acceptance from DEVELOPMENT: Kawe confirmation.

## Steps

1. Produce a short review packet (paths + checklist) Kawe can open: trial-report, sample day archives, how to re-run `npm run trial-7d`.
2. Record Kawe’s decision in-repo (decision note or checklist tick) — if blocked, list concrete fixes as follow-ups without inventing Kawe’s opinion.
3. Tick **P10-2** only when the packet exists and the docs state what Kawe must confirm; if Kawe has not signed off in-chat/repo, leave a clear “awaiting Kawe” note in DEVELOPMENT risks and still ship the packet.
4. Rewrite NEXT for **P10-3**.

## Acceptance

```bash
npm test
npm run build
npm run trial-7d -- --trial-dir tmp/trial-7d --beats 2
# Plus: review packet / checklist committed for Kawe
```

## Out of scope

- Deleting the trial life branch (P10-3), calendar three-month checkpoint (P10-4).
