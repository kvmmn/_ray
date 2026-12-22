import type { Callbacks } from "@langchain/core/callbacks/manager";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { JsonlArchivist } from "../archive/archivist";
import type { QuietDayReason } from "../engines/gpu-budget";
import { openLifeCheckpointer } from "./checkpointer";
import {
  FileEntryCheckpointStore,
  MemoryEntryCheckpointStore,
} from "./entry-checkpoints";
import { runHeartbeat } from "./heartbeat";
import {
  summarizeContactMetrics,
  subscribeContactMetrics,
  type ContactMetrics,
} from "./contact-metrics";
import {
  createDayTraceCallbacks,
  flushLangfuse,
  isLangfuseConfigured,
} from "./langfuse";
import { forceQuietFromEnv } from "./nodes";
import {
  cloneLifeState,
  createLifeState,
  parseLifeState,
  serializeLifeState,
} from "./state";
import { advanceTurnDay } from "./turn-guide";
import type { LifeState } from "./types";

/** Default slow-clock beats in one local day (architecture: start with 6). */
export const DEFAULT_DAY_BEATS = 6;

/**
 * Format a date as `YYYY-MM-DD` in `Europe/Berlin` so delayed UTC crons
 * running shortly after midnight do not collide with the next day.
 */
export function berlinDateStamp(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export type RunDayOptions = {
  /** Number of mock heartbeats (default 6). */
  beats?: number;
  /** Directory for events.jsonl + lineage.json. */
  archiveDir: string;
  /** Starting world queue (default: crimson-reef, pale-shelf). */
  queue?: string[];
  /** Optional SQLite checkpointer path for the day thread. */
  checkpointPath?: string;
  /** Seed LifeState (tests); otherwise loaded from `stateInPath` or created fresh. */
  seed?: LifeState;
  /** Optional path to load previous day's LifeState JSON when present. */
  stateInPath?: string;
  /** Optional path to write final LifeState JSON (for quality gates & next day). */
  stateOutPath?: string;
  /** Optional path for persistent pre-entry checkpoints JSON (`FileEntryCheckpointStore`). */
  entryCheckpointsPath?: string;
  /** Stable thread id when checkpointing (default: ray-day). */
  threadId?: string;
  /** Clock used for real ISO-8601 `Turn.enteredAt` timestamps. */
  now?: () => Date;
  /**
   * When continuing an open Turn, advance `turn.day` by 1 once at day wake
   * before running intraday beats (default: true).
   */
  advanceDay?: boolean;
  /** Force quiet-day Contacts (also reads RAY_FORCE_QUIET). */
  forceQuiet?: boolean | QuietDayReason;
  /** Extra LangChain callbacks (tests). */
  callbacks?: Callbacks;
  /**
   * Langfuse day trace (P9-1). Default: on when LANGFUSE_* secrets exist.
   * Pass `false` to force off; `true` to require env (still no-ops if missing).
   */
  langfuse?: boolean | { sessionId?: string; tags?: string[] };
};

export type RunDayResult = {
  beats: number;
  deaths: number;
  events: number;
  mediumId: string | null;
  day: number | null;
  archiveDir: string;
  eventsPath: string;
  lineagePath: string;
  state: LifeState;
  /** Whether Langfuse callbacks were attached for this day. */
  langfuseEnabled: boolean;
  /** Contact / quiet metrics collected during the day (P9-2). */
  contacts: ContactMetrics[];
  /** Rollup of {@link contacts}. */
  contactSummary: ReturnType<typeof summarizeContactMetrics>;
};

/**
 * Run one local mock day: N heartbeats + JSONL archive (P5-7 / R1-1).
 * Continues from `stateInPath` when present; advances `turn.day` once per wake.
 */
export async function runDay(options: RunDayOptions): Promise<RunDayResult> {
  const beats = options.beats ?? DEFAULT_DAY_BEATS;
  if (!Number.isInteger(beats) || beats < 1) {
    throw new RangeError(`beats must be a positive integer, got ${beats}`);
  }
  if (!options.archiveDir.trim()) {
    throw new RangeError("archiveDir must be non-empty");
  }

  mkdirSync(options.archiveDir, { recursive: true });
  const archivist = new JsonlArchivist({ dir: options.archiveDir });
  const entryStore = options.entryCheckpointsPath?.trim()
    ? new FileEntryCheckpointStore(options.entryCheckpointsPath)
    : new MemoryEntryCheckpointStore();
  const checkpointer = options.checkpointPath
    ? openLifeCheckpointer(options.checkpointPath)
    : undefined;
  const threadId = options.threadId ?? "ray-day";

  let state: LifeState;
  if (options.seed) {
    state = cloneLifeState(options.seed);
  } else if (options.stateInPath?.trim() && existsSync(options.stateInPath)) {
    state = parseLifeState(readFileSync(options.stateInPath, "utf8"));
  } else {
    state = createLifeState({
      queue: options.queue ?? ["crimson-reef", "pale-shelf"],
      deaths: 0,
      turn: null,
    });
  }

  // Advance calendar day once at wake when continuing an open Turn.
  if (state.turn && options.advanceDay !== false) {
    state = {
      ...state,
      turn: advanceTurnDay(state.turn),
    };
  }

  const forceQuiet = options.forceQuiet ?? forceQuietFromEnv() ?? undefined;

  const sessionId =
    (typeof options.langfuse === "object" && options.langfuse.sessionId) ||
    options.threadId ||
    "ray-day";

  const langfuseWanted =
    options.langfuse === false
      ? false
      : options.langfuse === true
        ? true
        : options.langfuse === undefined
          ? isLangfuseConfigured()
          : true;

  const dayTrace = await createDayTraceCallbacks({
    enabled: langfuseWanted,
    sessionId,
    tags:
      typeof options.langfuse === "object" ? options.langfuse.tags : undefined,
    callbacks: options.callbacks,
  });

  const contacts: ContactMetrics[] = [];
  const unsubscribe = subscribeContactMetrics((m) => {
    contacts.push(m);
  });

  try {
    for (let i = 0; i < beats; i += 1) {
      state = await runHeartbeat(state, {
        archivist,
        entryStore,
        checkpointer,
        threadId: checkpointer ? threadId : undefined,
        interaction: forceQuiet ? { forceQuiet } : undefined,
        now: options.now,
        // Day owns the Langfuse handler; beats only forward the shared list.
        langfuse: false,
        callbacks: dayTrace.callbacks,
      });
    }
  } finally {
    unsubscribe();
    if (dayTrace.enabled) {
      await flushLangfuse();
    }
  }

  if (options.stateOutPath?.trim()) {
    mkdirSync(dirname(options.stateOutPath), { recursive: true });
    writeFileSync(options.stateOutPath, serializeLifeState(state));
  }

  const lineage = archivist.getLineage();
  const contactSummary = summarizeContactMetrics(contacts);
  return {
    beats,
    deaths: state.deaths,
    events: lineage.eventCount,
    mediumId: state.turn?.mediumId ?? null,
    day: state.turn?.day ?? null,
    archiveDir: options.archiveDir,
    eventsPath: archivist.eventsPath,
    lineagePath: archivist.lineagePath,
    state,
    langfuseEnabled: dayTrace.enabled,
    contacts,
    contactSummary,
  };
}

export type DayCliOptions = {
  beats: number;
  archiveDir: string;
  checkpointPath?: string;
  stateInPath?: string;
  stateOutPath?: string;
  entryCheckpointsPath?: string;
  help: boolean;
};

export const DAY_USAGE = [
  "Usage: npm run day -- [options]",
  "",
  "Runs one local mock day (heartbeats + JSONL archive). No GPU.",
  "Langfuse tracing turns on when LANGFUSE_PUBLIC_KEY + LANGFUSE_SECRET_KEY are set.",
  "",
  "Options:",
  "  --beats <n>                  Heartbeats in the day (default: 6)",
  "  --archive-dir <path>         Output dir for events.jsonl + lineage.json",
  "                               (default: tmp/day)",
  "  --checkpoint <path>          Optional SQLite checkpointer file",
  "  --state-in <path>            Load previous day's LifeState JSON if it exists",
  "  --state-out <path>           Write final LifeState JSON (quality gates)",
  "  --entry-checkpoints <path>   Persist pre-entry checkpoints JSON on disk",
  "  -h, --help                   Show this help",
].join("\n");

export function parseDayArgs(argv: string[]): DayCliOptions {
  let beats = DEFAULT_DAY_BEATS;
  let archiveDir = "tmp/day";
  let checkpointPath: string | undefined;
  let stateInPath: string | undefined;
  let stateOutPath: string | undefined;
  let entryCheckpointsPath: string | undefined;
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg === "-h" || arg === "--help") {
      help = true;
      continue;
    }
    if (arg === "--beats") {
      const raw = argv[++i];
      if (raw === undefined) throw new Error("--beats requires a value");
      beats = Number(raw);
      if (!Number.isInteger(beats) || beats < 1) {
        throw new Error(`--beats must be a positive integer, got ${raw}`);
      }
      continue;
    }
    if (arg === "--archive-dir") {
      const raw = argv[++i];
      if (!raw) throw new Error("--archive-dir requires a path");
      archiveDir = raw;
      continue;
    }
    if (arg === "--checkpoint") {
      const raw = argv[++i];
      if (!raw) throw new Error("--checkpoint requires a path");
      checkpointPath = raw;
      continue;
    }
    if (arg === "--state-in") {
      const raw = argv[++i];
      if (!raw) throw new Error("--state-in requires a path");
      stateInPath = raw;
      continue;
    }
    if (arg === "--state-out") {
      const raw = argv[++i];
      if (!raw) throw new Error("--state-out requires a path");
      stateOutPath = raw;
      continue;
    }
    if (arg === "--entry-checkpoints") {
      const raw = argv[++i];
      if (!raw) throw new Error("--entry-checkpoints requires a path");
      entryCheckpointsPath = raw;
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  return {
    beats,
    archiveDir,
    checkpointPath,
    stateInPath,
    stateOutPath,
    entryCheckpointsPath,
    help,
  };
}

export function formatDaySummary(result: RunDayResult): string {
  const c = result.contactSummary;
  return (
    `day ok beats=${result.beats} deaths=${result.deaths} ` +
    `events=${result.events} medium=${result.mediumId ?? "-"} ` +
    `turnDay=${result.day ?? "-"} archive=${result.archiveDir}` +
    ` langfuse=${result.langfuseEnabled ? "on" : "off"}` +
    ` contacts=${c.contacts} quiet=${c.quiet}` +
    ` gpuSec=${c.spentSec} wallMs=${c.wallMs}`
  );
}
