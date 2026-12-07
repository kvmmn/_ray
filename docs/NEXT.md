# Next task: P8-4 — doorman (type / size / dedupe / HEIC→PNG / strip GPS / 1024px)

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P8-5** (navigation preview + confirm; queue order) — next task of phase 8.

**Phase:** 8, Nest web & world intake  ·  **Depends on:** P8-3 (mobile upload page) — done  ·  **Size:** medium

## Why

Phone uploads must be safe for a public repo: reject bad types/sizes/duplicates, convert HEIC, strip GPS/metadata, and resize the long edge to 1024px before anything joins the world queue.

## Context

```
docs/architecture/06-world-intake.md
nest/api/intake.js
nest/lib/intake.js
nest/lib/intake-store.js
docs/notes/nest-vercel.md
```

Acceptance from DEVELOPMENT: test with a photo that has GPS — metadata must be gone after intake.

## Steps

1. Harden `/api/intake` (or a shared doorman module): type allow-list, size cap (architecture: 20MB when platform allows; document Hobby limits), content fingerprint dedupe, HEIC→PNG, strip EXIF/GPS, long edge 1024px (keep original bytes only if architecture still requires — prefer strip+resize for the queued surface).
2. Clear Persian error messages on the `/new` form for each reject reason.
3. Add a fixture image with GPS in tests; assert GPS tags are absent on the stored/normalized output.
4. Tick **P8-4**, phase 8 → ۴/۸; rewrite NEXT for **P8-5**.

## Acceptance

```bash
npm test
npm run test:nest
npm run build
npm --prefix nest run build
# Plus: GPS fixture stripped in doorman unit/integration test
```

## Out of scope

- Navigation preview / queue reorder — **P8-5**.
- Journal / video pages — **P8-6**.
- Playwright mobile timing — **P8-8**.
