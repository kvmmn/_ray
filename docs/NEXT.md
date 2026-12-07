# Next task: P8-3 — mobile “new world” upload page

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P8-4** (doorman: type/size/dedupe/HEIC→PNG/strip GPS/1024px) — next task of phase 8.

**Phase:** 8, Nest web & world intake  ·  **Depends on:** P8-2 (password gate) — done  ·  **Size:** medium

## Why

Kawe must add a world from a phone in under a minute: pick from gallery, give a title, send. This is the main intake path in `docs/architecture/06-world-intake.md`. Later tasks harden the doorman and navigation preview; this task ships the mobile page shell + submit path into a queue stub.

## Context

```
docs/architecture/06-world-intake.md
docs/notes/nest-vercel.md
nest/                 # gated shell (login → /home)
docs/concept/02-glossary.md   # world/nest terms — never biological names
```

Acceptance from DEVELOPMENT: works on iPhone and Android (viewport + file picker).

## Steps

1. Behind the nest gate, add a “دنیای تازه” page (mobile-first): gallery image picker, title field, submit.
2. On submit, accept the file client-side and POST to a nest API that stores an intake stub (e.g. Blob or temporary store) and returns a clear “رسید” / error — full doorman rules are **P8-4**; here validate only “image present + title non-empty”.
3. Keep glossary names (world / nest / medium). Document any new Vercel Env in `secrets-layout.md` / `nest-vercel.md` if Blob or similar is required.
4. Tick **P8-3**, phase 8 → ۳/۸; rewrite NEXT for **P8-4**.

## Acceptance

```bash
npm test
npm run test:nest
npm run build
npm --prefix nest run build
# Plus: on a phone-sized viewport, pick image + title → success ack (manual or Playwright smoke)
```

## Out of scope

- Full doorman (HEIC, GPS strip, 1024px, dedupe) — **P8-4**.
- Navigation preview / queue reorder — **P8-5**.
- Journal / video pages — **P8-6**.
