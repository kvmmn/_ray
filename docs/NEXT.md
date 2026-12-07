# Next task: P8-6 — journal and video pages on the nest

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P8-7** (daily nest guardian: notify if a day was missed) — next task of phase 8.

**Phase:** 8, Nest web & world intake  ·  **Depends on:** P8-5 (preview + queue) — done  ·  **Size:** medium

## Why

Kawe should read the daily journal and watch the day’s video on the phone-sized nest, behind the same password gate — closing the “home” loop in `docs/architecture/06-world-intake.md` / nest notes.

## Context

```
docs/notes/nest-vercel.md
nest/                 # gated shell; /home /new /api/*
life/                 # journal + frames/videos on the life branch (see P6/P7)
docs/architecture/    # observer journal template
```

Acceptance from DEVELOPMENT: readable on a phone.

## Steps

1. Add nest pages (or `/home` sections) for journal and daily video, mobile-first, behind the gate.
2. Wire content from the `life` branch artifacts (fetch/raw URL, Blob mirror, or documented sync) — keep secrets out of git; document any new Env.
3. Tick **P8-6**, phase 8 → ۶/۸; rewrite NEXT for **P8-7**.

## Acceptance

```bash
npm test
npm run test:nest
npm run build
npm --prefix nest run build
# Plus: journal + video readable on a phone-sized viewport
```

## Out of scope

- Nest guardian cron — **P8-7**.
- Full Playwright mobile timing suite — **P8-8**.
