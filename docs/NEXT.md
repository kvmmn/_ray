# Next task: P10-3 — Wipe trial life branch and start day 1

> Any agent: this is the only task to do now **after Kawe confirms** the P10-2 review packet (`docs/notes/kawe-trial-review.md`). If the decision row is still empty, stop and write the question in DEVELOPMENT §7 — do not wipe `life`.

**Phase:** 10, Formal birth  ·  **Depends on:** P10-2 packet + **Kawe sign-off**  ·  **Size:** medium (destructive to trial memory)

## Why

Trial archives proved the loop. Real birth needs a clean `life` branch day 1 — not mixed with mock trial noise.

## Context

```
docs/notes/kawe-trial-review.md        # must show Kawe decision = تأیید
docs/notes/life-branch.md
docs/notes/seven-day-trial.md
docs/notes/life-yml.md
.github/workflows/life.yml
```

Acceptance from DEVELOPMENT: Kawe confirmation.

## Steps

1. Verify `docs/notes/kawe-trial-review.md` decision row is filled with Kawe’s تأیید (or equivalent explicit approval in-repo). If not, stop.
2. Document and perform a safe reset of trial content on the `life` branch (scaffold folders only / clear events-journal-frames as Kawe agreed) — never delete `main`.
3. Record that formal day 1 may begin (life.yml / first real wake).
4. Tick **P10-3**, phase 10 → ۳/۴; rewrite NEXT for **P10-4**.

## Acceptance

```bash
npm test
npm run build
# Plus: life branch reset per Kawe; day-1 ready note in docs
```

## Out of scope

- Three-month calendar checkpoint (P10-4).
- Inventing Kawe’s approval.
