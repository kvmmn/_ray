# Next task: P6-9 — secrets stay out of the repo

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P7-1** (observer agent) — first task of phase 7.

**Phase:** 6, Daily automation  ·  **Depends on:** P6-8 (scheduler keep-alive) — done  ·  **Size:** small

## Why

Daily life and future observer/GPU paths need keys in GitHub Secrets / Cursor Secrets only. Confirm nothing secret is committed, and document the checklist so Kawe can re-run the search anytime.

## Context

```
docs/notes/secrets-layout.md
docs/constraints.md
docs/architecture/05-daily-life.md
.github/workflows/life.yml
.github/workflows/ci.yml
```

Acceptance from DEVELOPMENT: search audit — no keys in code.

## Steps

1. Search the tree for common leak patterns (`HF_TOKEN=`, `sk-`, `ghp_`, `AKIA`, private key headers, `.env` committed, etc.). Fix any real leak; never print secret values.
2. Write Persian note `docs/notes/secrets-audit.md` with the commands used, results, and what still belongs only in GitHub/Cursor Secrets for phase 6+.
3. Tick **P6-9**, phase 6 → ۹/۹ (done), section 8; rewrite NEXT for **P7-1**.

## Acceptance

```bash
npm test
npm run build
# Plus: documented search with zero committed secrets
```

## Out of scope

- Populating every GitHub Secret value (Kawe’s dashboard).
- Observer / Gemma wiring (**P7**).
- Nest Vercel env (**P8**).
