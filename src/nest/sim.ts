import { mkdirSync } from "node:fs";
import { JsonlArchivist } from "../archive/archivist";
import { cloneGenome, genomeDistance } from "../genome";
import type { Genome } from "../genome/types";
import { applyDeathKeeper } from "./death-keeper";
import { MemoryEntryCheckpointStore } from "./entry-checkpoints";
import { runHeartbeat } from "./heartbeat";
import { cloneLifeState, createLifeState } from "./state";
import { advanceTurnDay } from "./turn-guide";
import type { LifeState } from "./types";

export const DEFAULT_SIM_DAYS = 30;
/** Beats per simulated day — keep small for CI wall time. */
export const DEFAULT_SIM_BEATS_PER_DAY = 2;

export type RunSimulationOptions = {
  days?: number;
  beatsPerDay?: number;
  archiveDir: string;
  queue?: string[];
  seed?: LifeState;
  /**
   * 1-based day index on which to force a DeathKeeper rollback fixture
   * (vitality collapse applied directly — self/breath can revive 0→ε inside
   * a normal heartbeat before death_keeper runs). Default: 8.
   */
  forceDeathOnDay?: number | null;
};

export type RunSimulationResult = {
  days: number;
  beatsPerDay: number;
  totalBeats: number;
  deaths: number;
  events: number;
  /** Peak combined genome distance vs day-0 seed during the run. */
  maxGenomeDistance: number;
  /** Final combined distance vs day-0 seed. */
  finalGenomeDistance: number;
  deathEvents: number;
  heartbeatEvents: number;
  archiveDir: string;
  state: LifeState;
};

/**
 * Multi-day mock life simulation (P5-8).
 * Chains heartbeats on one LifeState + shared entry store + JSONL archive.
 */
export async function runSimulation(
  options: RunSimulationOptions,
): Promise<RunSimulationResult> {
  const days = options.days ?? DEFAULT_SIM_DAYS;
  const beatsPerDay = options.beatsPerDay ?? DEFAULT_SIM_BEATS_PER_DAY;
  const forceDeathOnDay =
    options.forceDeathOnDay === undefined ? 8 : options.forceDeathOnDay;

  if (!Number.isInteger(days) || days < 1) {
    throw new RangeError(`days must be a positive integer, got ${days}`);
  }
  if (!Number.isInteger(beatsPerDay) || beatsPerDay < 1) {
    throw new RangeError(
      `beatsPerDay must be a positive integer, got ${beatsPerDay}`,
    );
  }
  if (!options.archiveDir.trim()) {
    throw new RangeError("archiveDir must be non-empty");
  }

  mkdirSync(options.archiveDir, { recursive: true });
  const archivist = new JsonlArchivist({ dir: options.archiveDir });
  const entryStore = new MemoryEntryCheckpointStore();

  let state =
    options.seed ??
    createLifeState({
      queue: options.queue ?? ["crimson-reef", "pale-shelf"],
      deaths: 0,
      turn: null,
    });

  const seedGenome: Genome = cloneGenome(state.genome);
  let maxGenomeDistance = 0;
  let totalBeats = 0;

  for (let day = 1; day <= days; day += 1) {
    if (day > 1 && state.turn) {
      state = {
        ...state,
        turn: advanceTurnDay(state.turn),
      };
    }
    for (let beat = 1; beat <= beatsPerDay; beat += 1) {
      if (
        forceDeathOnDay !== null &&
        day === forceDeathOnDay &&
        beat === 1 &&
        state.deaths === 0
      ) {
        // Documented fixture: call DeathKeeper directly (breath can lift
        // vitality off zero inside `self` before death_keeper in a normal beat).
        const beforeDeath = cloneLifeState(state);
        const dying = cloneLifeState(state);
        dying.body = {
          ...dying.body,
          vitality: 0,
          form: [...dying.body.form],
        };
        const kept = applyDeathKeeper(dying, entryStore);
        state = kept.state;
        archivist.recordHeartbeat(beforeDeath, state);
        totalBeats += 1;
        const distAfterDeath = genomeDistance(seedGenome, state.genome).combined;
        if (distAfterDeath > maxGenomeDistance) maxGenomeDistance = distAfterDeath;
        continue;
      }

      state = await runHeartbeat(state, { archivist, entryStore });
      totalBeats += 1;

      const dist = genomeDistance(seedGenome, state.genome).combined;
      if (dist > maxGenomeDistance) maxGenomeDistance = dist;
    }
  }

  const events = archivist.readEvents();
  const deathEvents = events.filter((e) => e.kind === "death").length;
  const heartbeatEvents = events.filter((e) => e.kind === "heartbeat").length;
  const finalGenomeDistance = genomeDistance(seedGenome, state.genome).combined;

  return {
    days,
    beatsPerDay,
    totalBeats,
    deaths: state.deaths,
    events: events.length,
    maxGenomeDistance,
    finalGenomeDistance,
    deathEvents,
    heartbeatEvents,
    archiveDir: options.archiveDir,
    state,
  };
}
