# Next task: P10-1 — Seven-day automatic trial on crimson-reef

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P10-2** (Kawe review of outputs). Phase 9 is complete.

**Phase:** 10, Formal birth  ·  **Depends on:** P9-4 (phase 9 done)  ·  **Size:** large

## Why

Before real day 1, Ray must survive seven consecutive automated days on `crimson-reef` (mock or live stack as available) with archives, frames/gates, and failures fixed — proof the life loop holds.

## Context

```
docs/DEVELOPMENT.md                    # P10-1 acceptance
docs/notes/life-yml.md
docs/notes/run-day.md
docs/notes/quality-gates.md
docs/notes/sim-30d.md
.github/workflows/life.yml
src/nest/day.ts
src/nest/sim.ts
```

Acceptance from DEVELOPMENT: 7 of 7 days succeed or errors fixed.

## Steps

1. Define a seven-day trial harness (script and/or workflow_dispatch) that runs days 1…7 on `crimson-reef`, writing archives under a clear trial path (temp or `life` trial prefix — document which).
2. Ensure quality gates / notify / journal paths that already exist are exercised or stubbed safely without secrets in CI.
3. Add a test or CI job that proves seven consecutive successful mock days (or documents live requirements for Kawe).
4. Tick **P10-1**, phase 10 → ۱/۴; rewrite NEXT for **P10-2**.

## Acceptance

```bash
npm test
npm run build
# Plus: seven consecutive successful trial days (mock path in CI)
```

## Out of scope

- Kawe aesthetic sign-off (P10-2), wiping trial life branch (P10-3), calendar checkpoint (P10-4).
