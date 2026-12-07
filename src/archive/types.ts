import type { DeathCause } from "../nest/death-keeper";
import type { QuietDayReason } from "../engines/gpu-budget";

/** Append-only life events (no secrets, no GPU payloads). */
export type ArchiveEventKind =
  | "heartbeat"
  | "turn_enter"
  | "turn_leave"
  | "contact"
  | "gene_shift"
  | "death"
  | "quiet_day";

export type ArchiveEventBase = {
  id: string;
  /** ISO-8601 timestamp (UTC). */
  at: string;
  kind: ArchiveEventKind;
};

export type HeartbeatArchiveEvent = ArchiveEventBase & {
  kind: "heartbeat";
  mediumId: string | null;
  day: number | null;
  deaths: number;
};

export type TurnEnterArchiveEvent = ArchiveEventBase & {
  kind: "turn_enter";
  mediumId: string;
  checkpointId: string;
  day: number;
};

export type TurnLeaveArchiveEvent = ArchiveEventBase & {
  kind: "turn_leave";
  mediumId: string;
  day: number;
  /** Why the guide left, when known. */
  reason?: "week_cap" | "novelty_stagnant" | "death" | "unknown";
};

export type ContactArchiveEvent = ArchiveEventBase & {
  kind: "contact";
  mediumId: string;
  perturbation: string;
  intensity: number;
};

export type GeneShiftArchiveEvent = ArchiveEventBase & {
  kind: "gene_shift";
  /** Ranked gene sentence after the Contact (symbols only). */
  genes: string[];
  previousHead: string[];
};

export type DeathArchiveEvent = ArchiveEventBase & {
  kind: "death";
  /** Best-effort; heartbeat diff may only know that deaths increased. */
  cause: DeathCause | "unknown";
  deaths: number;
  rollback: "entry_checkpoint" | "soft_revive" | "unknown";
};

/** Inner Contact skipped — outer strand / self still ran (P6-6). */
export type QuietDayArchiveEvent = ArchiveEventBase & {
  kind: "quiet_day";
  reason: QuietDayReason;
  mediumId: string | null;
  /** Sanitized detail for the observer (no secrets). */
  detail?: string;
  attempts?: number;
};

export type ArchiveEvent =
  | HeartbeatArchiveEvent
  | TurnEnterArchiveEvent
  | TurnLeaveArchiveEvent
  | ContactArchiveEvent
  | GeneShiftArchiveEvent
  | DeathArchiveEvent
  | QuietDayArchiveEvent;

/** Compact lineage rollup beside the JSONL log. */
export type LineageIndex = {
  eventCount: number;
  deaths: number;
  lastEventId: string | null;
  kinds: Partial<Record<ArchiveEventKind, number>>;
};
