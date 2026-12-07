# Next task: P9-1 — Wire Langfuse to the life graph

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P9-2** (GPU cost/time in Langfuse). Phase 8 is complete.

**Phase:** 9, Monitoring  ·  **Depends on:** P8-8 (phase 8 done)  ·  **Size:** medium

## Why

Every day run should leave a readable trace in Langfuse (Hobby cloud): graph nodes, model calls, timings. That feed is also raw material for the journal and weekly contact sheet.

## Context

```
docs/architecture/02-stack.md          # Langfuse chosen over LangSmith
docs/architecture/03-observer-journal.md
docs/architecture/05-daily-life.md
docs/notes/secrets-layout.md           # LANGFUSE_PUBLIC_KEY / SECRET_KEY / HOST
docs/notes/life-graph.md
docs/notes/run-day.md
src/nest/                              # LangGraph life / heartbeat
scripts/day.mjs                        # npm run day
```

Acceptance from DEVELOPMENT: trace a full day.

## Steps

1. Add a free-tier Langfuse client (official SDK / LangChain callback) behind env vars from `secrets-layout.md`. Missing keys must no-op cleanly so CI stays secret-free.
2. Attach tracing to `runDay` / heartbeat graph so one local day produces one Langfuse trace (or a documented mock/fixture when keys are absent).
3. Document how Kawe sets the three Langfuse secrets (GitHub Actions + local `.env` never committed).
4. Add a unit or integration check that the wiring path is exercised (handler constructed, or mock span recorded) without requiring live Langfuse in CI.
5. Tick **P9-1**, phase 9 → ۱/۴; rewrite NEXT for **P9-2**.

## Acceptance

```bash
npm test
npm run test:nest
npm run build
# With LANGFUSE_* set locally (optional smoke): npm run day — see a day trace in Langfuse Hobby
```

## Out of scope

- GPU cost charts (P9-2), weekly contact sheet (P9-3), Kawe score labels (P9-4).
- Paid Langfuse plan; stay on Hobby / self-host later only by Kawe decision.
