import { createGenome, type Epigenome } from "../genome";
import type { Body } from "../self/types";
import type { LifeState, Turn } from "./types";

/**
 * SQLite checkpoints JSON-encode Float32Array as `{ "0": n, ... }`.
 * Revive typed arrays so restored state matches the §2.1 Genome contract.
 */
export function hydrateLifeState(raw: unknown): LifeState {
  if (!raw || typeof raw !== "object") {
    throw new RangeError("invalid LifeState checkpoint values");
  }
  const s = raw as Record<string, unknown>;
  if (!s.body || !s.genome || !Array.isArray(s.queue) || typeof s.deaths !== "number") {
    throw new RangeError("LifeState checkpoint missing required fields");
  }

  const body = hydrateBody(s.body);
  const genomeRaw = s.genome as Record<string, unknown>;
  const outer = genomeRaw.outer as Record<string, unknown>;
  if (!outer || !genomeRaw.inner) {
    throw new RangeError("LifeState checkpoint genome.outer/inner missing");
  }
  const inner = genomeRaw.inner as { genes?: unknown };
  if (!Array.isArray(inner.genes)) {
    throw new RangeError("LifeState checkpoint genome.inner.genes missing");
  }

  const shape = outer.shape as [number, number];
  const epigenome = (genomeRaw.epigenome as Epigenome | undefined) ?? {
    marks: [],
  };
  const genome = createGenome({
    inner: { genes: inner.genes.map(String) },
    outer: {
      nca: reviveFloat32(outer.nca),
      seed: reviveUint8(outer.seed),
      shape: [Number(shape[0]), Number(shape[1])],
    },
    epigenome,
    version: Number(genomeRaw.version ?? 1),
  });

  return {
    body,
    genome,
    turn: hydrateTurn(s.turn),
    queue: s.queue.map(String),
    deaths: s.deaths,
  };
}

function hydrateBody(raw: unknown): Body {
  const b = raw as Body;
  return {
    ...b,
    form: Array.isArray(b.form) ? [...b.form] : [],
  };
}

function hydrateTurn(raw: unknown): Turn | null {
  if (raw == null) return null;
  const t = raw as Turn;
  const turn: Turn = {
    mediumId: String(t.mediumId),
    enteredAt: String(t.enteredAt),
    checkpointId: String(t.checkpointId),
    day: Number(t.day),
    novelty: Array.isArray(t.novelty) ? t.novelty.map(Number) : [],
  };
  if (Array.isArray(t.visited)) {
    turn.visited = t.visited.map((v) => ({
      x: Number(v.x),
      y: Number(v.y),
      kind: v.kind,
      weight: Number(v.weight),
    }));
  }
  if (t.entryProgramScores && typeof t.entryProgramScores === "object") {
    turn.entryProgramScores = { ...t.entryProgramScores };
  }
  return turn;
}

function reviveFloat32(value: unknown): Float32Array {
  if (value instanceof Float32Array) return new Float32Array(value);
  if (Array.isArray(value)) return new Float32Array(value.map(Number));
  if (value && typeof value === "object") {
    return new Float32Array(numericObjectToArray(value as Record<string, unknown>));
  }
  throw new RangeError("expected Float32Array-compatible nca values");
}

function reviveUint8(value: unknown): Uint8Array {
  if (value instanceof Uint8Array) return new Uint8Array(value);
  if (Array.isArray(value)) return new Uint8Array(value.map(Number));
  if (value && typeof value === "object") {
    return new Uint8Array(numericObjectToArray(value as Record<string, unknown>));
  }
  throw new RangeError("expected Uint8Array-compatible seed values");
}

function numericObjectToArray(obj: Record<string, unknown>): number[] {
  return Object.keys(obj)
    .filter((k) => /^\d+$/.test(k))
    .map(Number)
    .sort((a, b) => a - b)
    .map((k) => Number(obj[String(k)]));
}
