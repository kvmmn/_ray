# Ray — `life` branch

This branch holds **only** Ray's living memory, not application code.
Daily automation (P6+) commits here: one day ≈ one commit.

| Path | Role |
| --- | --- |
| `state/` | LangGraph SQLite checkpoints (`life-checkpoints.sqlite`, see `LIFE_CHECKPOINT_RELPATH` on `main`) |
| `journal/` | Observer journal pages |
| `frames/` | Daily stills / frames |
| `events/` | Archivist JSONL + lineage dumps |

Do not merge this branch into `main`. Code and docs for the layout live on `main` (`docs/notes/life-branch.md`).
