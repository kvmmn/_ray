import {
  cloneGenome,
  createGenome,
  type Genome,
} from "../genome";
import { createInitialInnerStrand } from "../genome/initial-inner";
import { createInitialOuterStrand } from "../genome/nca-initial";
import { birthBody } from "../self/body";
import type { Body } from "../self/types";
import type { LifeState, Turn } from "./types";

/** JSON-friendly LifeState (typed arrays become number[]). */
export type LifeStateSnapshot = {
  body: Body;
  genome: {
    inner: { genes: string[] };
    outer: {
      nca: number[];
      seed: number[];
      shape: [number, number];
    };
    epigenome: Genome["epigenome"];
    version: number;
  };
  turn: Turn | null;
  queue: string[];
  deaths: number;
};

function cloneTurn(turn: Turn): Turn {
  const out: Turn = {
    ...turn,
    novelty: [...turn.novelty],
  };
  if (turn.visited !== undefined) {
    out.visited = turn.visited.map((v) => ({ ...v }));
  }
  if (turn.entryProgramScores !== undefined) {
    out.entryProgramScores = { ...turn.entryProgramScores };
  }
  return out;
}

/** Fresh LifeState seeded with Ray's real 190-gene fibroblast strand and 32×32 NCA. */
export function createLifeState(
  overrides: Partial<LifeState> = {},
): LifeState {
  const genome =
    overrides.genome ??
    createGenome({
      inner: createInitialInnerStrand(),
      outer: createInitialOuterStrand(),
    });

  return {
    body: overrides.body ?? birthBody(),
    genome,
    turn: overrides.turn ? cloneTurn(overrides.turn) : null,
    queue: overrides.queue ? [...overrides.queue] : [],
    deaths: overrides.deaths ?? 0,
  };
}

export function cloneLifeState(state: LifeState): LifeState {
  return {
    body: { ...state.body, form: [...state.body.form] },
    genome: cloneGenome(state.genome),
    turn: state.turn ? cloneTurn(state.turn) : null,
    queue: [...state.queue],
    deaths: state.deaths,
  };
}

export function lifeStateToSnapshot(state: LifeState): LifeStateSnapshot {
  return {
    body: { ...state.body, form: [...state.body.form] },
    genome: {
      inner: { genes: [...state.genome.inner.genes] },
      outer: {
        nca: [...state.genome.outer.nca],
        seed: [...state.genome.outer.seed],
        shape: [...state.genome.outer.shape] as [number, number],
      },
      epigenome: {
        marks: state.genome.epigenome.marks.map((m) => ({ ...m })),
      },
      version: state.genome.version,
    },
    turn: state.turn ? cloneTurn(state.turn) : null,
    queue: [...state.queue],
    deaths: state.deaths,
  };
}

export function lifeStateFromSnapshot(snap: LifeStateSnapshot): LifeState {
  return {
    body: { ...snap.body, form: [...snap.body.form] },
    genome: createGenome({
      inner: { genes: [...snap.genome.inner.genes] },
      outer: {
        nca: new Float32Array(snap.genome.outer.nca),
        seed: new Uint8Array(snap.genome.outer.seed),
        shape: [...snap.genome.outer.shape] as [number, number],
      },
      epigenome: {
        marks: snap.genome.epigenome.marks.map((m) => ({ ...m })),
      },
      version: snap.genome.version,
    }),
    turn: snap.turn ? cloneTurn(snap.turn) : null,
    queue: [...snap.queue],
    deaths: snap.deaths,
  };
}

export function serializeLifeState(state: LifeState): string {
  return `${JSON.stringify(lifeStateToSnapshot(state), null, 2)}\n`;
}

export function parseLifeState(raw: string): LifeState {
  const snap = JSON.parse(raw) as LifeStateSnapshot;
  if (
    !snap ||
    typeof snap !== "object" ||
    !snap.body ||
    !snap.genome ||
    !Array.isArray(snap.queue) ||
    typeof snap.deaths !== "number"
  ) {
    throw new RangeError("invalid LifeState snapshot JSON");
  }
  return lifeStateFromSnapshot(snap);
}
