import type { Callbacks } from "@langchain/core/callbacks/manager";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { JsonlArchivist } from "../archive/archivist";
import type { QuietDayReason } from "../engines/gpu-budget";
import { openLifeCheckpointer } from "./checkpointer";
import { MemoryEntryCheckpointStore } from "./entry-checkpoints";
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
import { createLifeState, serializeLifeState } from "./state";
import type { LifeState } from "./types";

/** Default slow-clock beats in one local day (architecture: start with 6). */
export const DEFAULT_DAY_BEATS = 6;

export type RunDayOptions = {
  /** Number of mock heartbeats (default 6). */
  beats?: number;
  /** Directory for events.jsonl + lineage.json. */
  archiveDir: string;
  /** Starting world queue (default: crimson-reef, pale-shelf). */
  queue?: string[];
  /** Optional SQLite checkpointer path for the day thread. */
  checkpointPath?: string;
  /** Stable thread id when checkpointing (default: ray-day). */
  threadId?: string;
  /** Seed LifeState (tests); otherwise created fresh. */
  seed?: LifeState;
  /** Optional path to write final LifeState JSON (for quality gates). */
  stateOutPath?: string;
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
 * Run one local mock day: N heartbeats + JSONL archive (P5-7).
 * No network / GPU.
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
  const entryStore = new MemoryEntryCheckpointStore();
  const checkpointer = options.checkpointPath
    ? openLifeCheckpointer(options.checkpointPath)
    : undefined;
  const threadId = options.threadId ?? "ray-day";

  let state =
    options.seed ??
    createLifeState({
      queue: options.queue ?? ["crimson-reef", "pale-shelf"],
      deaths: 0,
      turn: null,
    });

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
  stateOutPath?: string;
  help: boolean;
};

export const DAY_USAGE = [
  "Usage: npm run day -- [options]",
  "",
  "Runs one local mock day (heartbeats + JSONL archive). No GPU.",
  "Langfuse tracing turns on when LANGFUSE_PUBLIC_KEY + LANGFUSE_SECRET_KEY are set.",
  "",
  "Options:",
  "  --beats <n>           Heartbeats in the day (default: 6)",
  "  --archive-dir <path>  Output dir for events.jsonl + lineage.json",
  "                        (default: tmp/day)",
  "  --checkpoint <path>   Optional SQLite checkpointer file",
  "  --state-out <path>    Write final LifeState JSON (quality gates)",
  "  -h, --help            Show this help",
].join("\n");

export function parseDayArgs(argv: string[]): DayCliOptions {
  let beats = DEFAULT_DAY_BEATS;
  let archiveDir = "tmp/day";
  let checkpointPath: string | undefined;
  let stateOutPath: string | undefined;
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
    if (arg === "--state-out") {
      const raw = argv[++i];
      if (!raw) throw new Error("--state-out requires a path");
      stateOutPath = raw;
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  return { beats, archiveDir, checkpointPath, stateOutPath, help };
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
