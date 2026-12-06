# Next task: P1-1 — move Ray into `src/self/` and add unit tests

> Any agent: this is the only task to do now. When it is done, follow step 5 of `AGENTS.md` and rewrite this file for **P1-2** (see `docs/DEVELOPMENT.md` section 4, phase 1).

**Phase:** 1, Ray itself  ·  **Depends on:** phase 0 (done)  ·  **Size:** small, about one hour

## Why

Every later phase (genome, life graph, daily runs) needs Ray's living code in one clear place and a test runner. This task changes no behaviour. It only moves files and adds Vitest so the next tasks can be test-first.

## Current state

```
src/main.ts              browser entry: canvas, form, trace list; imports ./ray/germ
src/styles.css
src/vite-env.d.ts
src/ray/                 body.ts channel.ts express.ts field.ts germ.ts membrane.ts pulse.ts trace.ts types.ts
src/tendencies/          breath.ts echo.ts   (import from ../ray/...)
```

## Target state

```
src/main.ts              imports ./self/germ (only the path changes)
src/self/                body.ts channel.ts express.ts field.ts germ.ts membrane.ts pulse.ts trace.ts types.ts
src/self/tendencies/     breath.ts echo.ts   (import from ../body, ../types)
src/self/body.test.ts    first unit tests
vitest.config.ts         (optional; defaults are fine if not needed)
```

## Steps

1. `git mv src/ray src/self` and `git mv src/tendencies src/self/tendencies`.
2. Fix imports:
   - `src/main.ts`: `./ray/germ` → `./self/germ`
   - `src/self/germ.ts`: `../tendencies/breath` → `./tendencies/breath`, same for `echo`
   - `src/self/tendencies/*.ts`: `../ray/body` → `../body`, `../ray/types` → `../types`
3. Add Vitest: `npm install -D vitest`, and in `package.json` scripts add `"test": "vitest run"`.
4. Write `src/self/body.test.ts` with at least:
   - `birthBody()` returns every numeric field finite, `vitality`, `warmth`, `tension`, `curiosity`, `coherence` within `[0, 1]`, and `form` has 12 entries.
   - `soften(value, min = 0, max = 1)` (a clamp, used by `tendencies/breath.ts`) returns `value` inside the range and the nearest bound outside it, including custom bounds.
   Read `src/self/body.ts` first; test the functions as they are, do not change them.
5. Add a test step to `.github/workflows/ci.yml` in the `prototype` job, after `npm ci`: `- run: npm test`.
6. Update docs that mention the old paths: `docs/prototype-v0.md`, `docs/architecture/04-code-layout.md` ("now" tree), `AGENTS.md` layout comment.

## Acceptance (all must pass)

```bash
npm run build      # no type errors
npm test           # new tests pass
npm run dev        # open the page: Ray looks and behaves exactly as before (breathing ring, trace list, typing a signal works)
grep -rn "src/ray\|/tendencies/" docs src --include=*.md --include=*.ts | grep -v "self/tendencies"   # no stale paths
```

CI on the pull request must be green (prototype build + tests, golden render).

## Out of scope

No behaviour change, no new features, no refactor of logic. Headless stepping is P1-2.

## When done

- Tick **P1-1** in `docs/DEVELOPMENT.md`, set phase 1 progress to 1/7, add a line to section 8.
- Rewrite this file for **P1-2: pure `step(state, dt, rng)` without `window` or `canvas`**, with the same sections: why, current state, target state, steps, acceptance, out of scope, when done.
