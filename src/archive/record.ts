import type { LifeState } from "../nest/types";
import type { ArchiveEvent } from "./types";

function newEventId(kind: string): string {
  return `${kind}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function genesEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Diff before/after a heartbeat into archive events (facts only).
 * Does not invent Surveyor details; infers enter/leave/contact/death from LifeState.
 */
export function eventsFromHeartbeatDiff(
  before: LifeState,
  after: LifeState,
): ArchiveEvent[] {
  const at = nowIso();
  const events: ArchiveEvent[] = [];

  const entered =
    !before.turn && after.turn
      ? after.turn
      : before.turn &&
          after.turn &&
          before.turn.mediumId !== after.turn.mediumId
        ? after.turn
        : null;

  if (entered) {
    events.push({
      id: newEventId("turn_enter"),
      at,
      kind: "turn_enter",
      mediumId: entered.mediumId,
      checkpointId: entered.checkpointId,
      day: entered.day,
    });
  }

  const leftMedium =
    before.turn && !after.turn
      ? before.turn
      : before.turn &&
          after.turn &&
          before.turn.mediumId !== after.turn.mediumId
        ? before.turn
        : null;

  if (leftMedium) {
    const reason =
      after.deaths > before.deaths
        ? "death"
        : leftMedium.day >= 7
          ? "week_cap"
          : "unknown";
    events.push({
      id: newEventId("turn_leave"),
      at,
      kind: "turn_leave",
      mediumId: leftMedium.mediumId,
      day: leftMedium.day,
      reason,
    });
  }

  // Contact / gene shift: genes changed while (or after) a medium was active.
  if (!genesEqual(before.genome.inner.genes, after.genome.inner.genes)) {
    const mediumId =
      after.turn?.mediumId ?? before.turn?.mediumId ?? "unknown";
    events.push({
      id: newEventId("contact"),
      at,
      kind: "contact",
      mediumId,
      perturbation: `medium:${mediumId}`,
      intensity: 0.65,
    });
    events.push({
      id: newEventId("gene_shift"),
      at,
      kind: "gene_shift",
      genes: [...after.genome.inner.genes],
      previousHead: before.genome.inner.genes.slice(0, 8),
    });
  }

  if (after.deaths > before.deaths) {
    events.push({
      id: newEventId("death"),
      at,
      kind: "death",
      cause: "unknown",
      deaths: after.deaths,
      rollback: "unknown",
    });
  }

  events.push({
    id: newEventId("heartbeat"),
    at,
    kind: "heartbeat",
    mediumId: after.turn?.mediumId ?? null,
    day: after.turn?.day ?? null,
    deaths: after.deaths,
  });

  return events;
}
