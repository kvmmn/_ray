# AGENTS.md — start here

This file is read automatically by Claude Code, ChatGPT/Codex, Cursor, Google Antigravity, GitHub Copilot and most other coding agents. Whatever tool you are, follow it.

## What this project is

Ray is a digital creature born from code. Every day it wakes up by itself, lives inside image "worlds" made by the artist Kawe, is changed by them (a two-strand genome: CellGemma for the inner strand, a small neural cellular automaton for the body), can die and return to a checkpoint, and an observer writes a daily journal. It is an artwork, kept small and free to run.

- Overview (Persian): `README.md`
- Full plan, requirements, phases and task list (Persian): `docs/DEVELOPMENT.md`
- **The next task, fully specified: `docs/NEXT.md`**
- Glossary of names used in code: `docs/concept/02-glossary.md`

## When asked to "continue", "do the next task", or similar

1. Read `docs/NEXT.md`. Do exactly that task, nothing more.
2. If it depends on something not done, or you are unsure, write the question in `docs/DEVELOPMENT.md` section 7 (risks and open questions) and stop.
3. Work on a new branch named after the task id, for example `feat/P1-1-self-layout`. If your tool assigns its own branch name, use that.
4. Run the checks listed in the task and in "Commands" below. All must pass.
5. In the same pull request, update tracking:
   - tick the task in `docs/DEVELOPMENT.md` section 4 and update the phase table,
   - add one line to section 8 (date, tool, what was done, next step),
   - rewrite `docs/NEXT.md` for the following task in the same level of detail (context, files, steps, acceptance commands).
6. Open a pull request titled `<task id>: <short summary>`. Do not merge it; Kawe merges.

## Rules

- One task per pull request. Keep changes small.
- Never disable, skip or delete a test to make CI pass.
- Never commit secrets. Keys live in GitHub Secrets or Vercel settings only.
- No paid services without Kawe's decision.
- The type contracts in `docs/DEVELOPMENT.md` section 2.1 change only with a line in `docs/decisions.md`.
- Docs for Kawe are in Persian (wrap in `<div dir="rtl">`). Code, comments, branch names and commit messages are in English.
- Worlds must never get biological or medical names. Use the glossary names (Nest, Medium, Niche, Turn, Genome, ...).
- The golden render test protects the world engine. If you change `engine/` or `manifest/` on purpose and the image changes, update `worlds/<id>/surface.png` in the same PR and say why.

## Commands

```bash
npm install
npm run build                 # type check + build
npm test                      # unit tests (Vitest)
npm run test:nest             # nest node:test suite
npm run test:nest:e2e         # Playwright mobile intake (npx --prefix nest playwright install chromium)
npm run trial-7d              # P10-1 seven mock days on crimson-reef
pip install -r requirements.txt
make -C engine
python3 tools/check_golden.py # golden render test
```

CI (`.github/workflows/ci.yml`) runs the build, unit tests, nest tests (including Playwright mobile e2e), and the golden render test on every pull request.

## Layout

```
docs/        concept, architecture, DEVELOPMENT.md (plan + tasks), NEXT.md (next task)
src/         TypeScript: Ray itself (src/self/)
engine/      C++20 SDF world renderer
manifest/    Python semantic layer for worlds (forces, archetypes, seams)
tools/       render, compare, golden test
worlds/      one folder per world (medium.json, surface.png, manifest.json)
media/       video, images, explainer poster source
```
