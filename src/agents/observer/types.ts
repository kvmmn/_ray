import type { ArchiveEvent } from "../../archive/types";

/** Pluggable narrative engine behind the Observer (Gemma / mock / Space). */
export type ObserverModel = {
  readonly id: string;
  /** Generate a short prose narrative from a day brief. */
  narrate(brief: DayBrief): Promise<string>;
};

/** Deterministic rollup of one calendar day of archive events. */
export type DayBrief = {
  /** UTC YYYY-MM-DD */
  date: string;
  eventCount: number;
  kinds: Partial<Record<ArchiveEvent["kind"], number>>;
  mediumIds: string[];
  deaths: number;
  contacts: number;
  geneShifts: number;
  quietDays: number;
  heartbeats: number;
  /** Compact bullet lines for the model prompt (no secrets). */
  highlights: string[];
};

export type JournalPage = {
  date: string;
  markdown: string;
  brief: DayBrief;
  modelId: string;
  /** ISO time when the page was written. */
  writtenAt: string;
};

export type ObserveDayInput = {
  date: string;
  events: ArchiveEvent[];
  model: ObserverModel;
  /** Optional author line in the page footer. */
  author?: string;
};
