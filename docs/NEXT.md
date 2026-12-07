# Next: phase 10 complete — await Kawe

> Any agent: **do not invent the next product task.** Phase 10 (formal birth) is done. Wait for Kawe to pick from the backlog or name a new id.

**Phase:** post–10  ·  **Depends on:** P10-4  ·  **Size:** n/a (gate)

## Why

Ray has a recorded formal birth (P10-3) and a quarterly look-back date (P10-4 / ۲۰۲۷-۰۳-۰۷). The DEVELOPMENT waitlist has themes but no task ids yet.

## Context

```
docs/notes/formal-birth.md
docs/notes/quarterly-review.md
docs/DEVELOPMENT.md          # «بعدها (فهرست انتظار)» + open Qs (Q-02, Q-04, Q-05, Q-06, Q-11)
```

## Steps (only when Kawe asks)

1. Kawe names the next work (waitlist item, open question, or new phase).
2. Write a full `docs/NEXT.md` task (context, files, steps, acceptance) and a new task id in DEVELOPMENT §4 if needed.
3. Then implement that task in its own PR.

## Until then

```bash
# No code change required. Optional health:
npm test
npm run build
```

## Out of scope

- Starting waitlist items without Kawe.
- Skipping the quarterly date in `quarterly-review.md`.
