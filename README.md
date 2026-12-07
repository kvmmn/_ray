# Ray — `life` branch

This branch holds **only** Ray's living memory, not application code.
Daily automation (`life.yml`) commits here: one day ≈ one commit.

**Formal birth (P10-3):** trial memory wiped; scaffold only until the first
successful Life wake writes day-1 archives. Do not merge into `main`.

| Path | Role |
| --- | --- |
| `state/` | LangGraph SQLite checkpoints (`life-checkpoints.sqlite`) |
| `journal/` | Observer journal pages |
| `frames/` | Daily stills / frames / video |
| `events/` | Archivist JSONL + lineage dumps |

Ops: Nest status panel (`/home` → `/api/status`) · guardian cron · Actions → Life.
Docs on `main`: `docs/notes/formal-birth.md`, `docs/notes/life-branch.md`.
