# Next task: P5-6 — archivist (JSONL events + lineage)

> Any agent: this is the only task to do now. When done, follow step 5 of `AGENTS.md` and rewrite this file for **P5-7** (`npm run day`).

**Phase:** 5, Life graph  ·  **Depends on:** P5-3…P5-5 (heartbeat, turn guide, death keeper) — done  ·  **Size:** medium

## Why

Every gene change, Contact, turn leave/enter, and death must be append-only history. The archivist writes JSONL (and a thin lineage index) so the observer and rollback forensics have facts — without putting secrets or GPU payloads in the log.

## Context

```
src/nest/heartbeat.ts       node chain
src/nest/death-keeper.ts    deaths counter
src/nest/turn-guide.ts      leave reasons
docs/architecture/01-agents.md  Archivist
docs/architecture/04-code-layout.md  archive/
```

## Steps

1. Add `src/archive/` (or `src/nest/archive.ts`): append-only JSONL writer + reader; event types for contact, gene_shift, turn_enter/leave, death, heartbeat.
2. Hook emitters from heartbeat nodes (or a thin wrapper around `runHeartbeat`) so one mock beat produces events.
3. Tests: write temp file; replay/count events; death event includes cause + deaths count (no secrets).
4. Short Persian note `docs/notes/archivist.md`.
5. Tick **P5-6**, phase 5 → ۶/۸, section 8; rewrite NEXT for **P5-7**.

## Acceptance

```bash
npm test
npm run build
```

## Out of scope

- Full `npm run day` (**P5-7**).
- Observer prose (**P7**).
- Pushing archive to the `life` branch (**P6**).
