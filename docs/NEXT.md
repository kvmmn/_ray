# Next task: P5-4 — turn navigator (novelty, week cap, queue)

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P5-5** (death keeper + checkpoint rollback).

**Phase:** 5, Life graph  ·  **Depends on:** P5-3 (heartbeat nodes + mock) — done  ·  **Size:** medium

## Why

The heartbeat can enter a Medium, but Ray must decide whether to **stay, leave, or return** using novelty, a one-week cap, and the world queue. P5-4 replaces the `turn_guide` stub with real policy so multi-day stays and queue drains behave as in the architecture.

## Context

```
src/nest/nodes.ts            turnGuideNode stub
src/nest/heartbeat.ts        graph wiring
src/agents/novelty.ts        novelty helpers (P3-3)
docs/architecture/01-agents.md  TurnGuide
docs/DEVELOPMENT.md §2.1     Turn { novelty, day, ... }
```

## Steps

1. Implement turn-guide policy (pure + node):
   - track novelty series on `Turn.novelty`;
   - leave when novelty stagnates (reuse P3-3 criterion) or `day` exceeds ~7;
   - on leave: clear/advance `turn`, pop/rotate `queue`, optional return-to-previous hook (document).
2. Wire `turnGuideNode` to that policy; keep orchestrator for first enter.
3. Tests: stay while novel; leave on stagnant novelty; leave on week cap; queue head advances.
4. Short Persian note `docs/notes/turn-guide.md`.
5. Tick **P5-4**, phase 5 → ۴/۸, section 8; rewrite NEXT for **P5-5**.

## Acceptance

```bash
npm test
npm run build
```

## Out of scope

- Death / time travel (**P5-5**).
- Archivist JSONL (**P5-6**).
- Live surveyor image pass inside the graph (stub OK if novelty is injected via Turn for tests).
