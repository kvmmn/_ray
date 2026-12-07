# Next task: P8-8 — Playwright mobile browser test with per-step timings

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for the **first open task of phase 9** (P9-1 Langfuse) — or the next unticked item if phase 8 still has gaps. Phase 8 ends after P8-8.

**Phase:** 8, Nest web & world intake  ·  **Depends on:** P8-7 (guardian) — done  ·  **Size:** medium

## Why

The phone intake path needs an automated browser test at mobile viewport that exercises gallery → title → submit → preview → confirm → queue, and records timings against the goals in `docs/architecture/06-world-intake.md`.

## Context

```
docs/architecture/06-world-intake.md   # speed table
docs/architecture/07-quality.md
nest/                                 # gated UI + APIs
.github/workflows/ci.yml
```

Acceptance from DEVELOPMENT: in CI; under intake timing goals.

## Steps

1. Add a Playwright (or equivalent) mobile-viewport smoke that walks the nest intake happy path (mock/auth as needed for CI without real secrets).
2. Record per-step timings; fail soft or assert against the architecture targets where practical in CI.
3. Wire into CI; never skip/disable to force green.
4. Tick **P8-8**, phase 8 → ۸/۸ (complete); rewrite NEXT for **P9-1**.

## Acceptance

```bash
npm test
npm run test:nest
npm run build
# Plus: Playwright mobile intake smoke in CI
```

## Out of scope

- Langfuse / monitoring phase 9 work beyond writing NEXT for P9-1.
