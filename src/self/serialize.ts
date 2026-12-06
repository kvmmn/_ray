import { createChannel } from "./channel";
import { createMembrane } from "./membrane";
import { restoreRng } from "./rng";
import type { SelfState } from "./step";
import {
  breathTendency,
  isBreathTendency,
  type BreathTendencyState,
} from "./tendencies/breath";
import {
  echoChildTendency,
  echoTendency,
  isEchoChildTendency,
  isEchoSeedTendency,
  type EchoChildTendencyState,
  type EchoSeedTendencyState,
} from "./tendencies/echo";
import { createTrace } from "./trace";
import type { Body, Field, Stimulus, Tendency, TraceEntry } from "./types";

export const SERIALIZE_VERSION = 1 as const;

export type SerializedBreathTendency = {
  id: "breath";
} & BreathTendencyState;

export type SerializedEchoSeedTendency = {
  id: "echo-seed";
} & EchoSeedTendencyState;

export type SerializedEchoTendency = {
  id: "echo";
} & EchoChildTendencyState;

export type SerializedTendency =
  | SerializedBreathTendency
  | SerializedEchoSeedTendency
  | SerializedEchoTendency;

export type SerializedSelfState = {
  version: typeof SERIALIZE_VERSION;
  body: Body;
  field: Field;
  clock: number;
  rngState: number | null;
  trace: TraceEntry[];
  channel: Stimulus[];
  tendencies: SerializedTendency[];
};

function expectRecord(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`Invalid serialized state: "${path}" must be an object`);
  }
  return value as Record<string, unknown>;
}

function expectFiniteNumber(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`Invalid serialized state: "${path}" must be a finite number`);
  }
  return value;
}

function expectNonNegativeInteger(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new Error(
      `Invalid serialized state: "${path}" must be a non-negative integer`,
    );
  }
  return value;
}

function expectUint32(value: unknown, path: string): number {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 0 ||
    value > 0xffffffff
  ) {
    throw new Error(
      `Invalid serialized state: "${path}" must be a 32-bit unsigned integer`,
    );
  }
  return value;
}

function expectString(value: unknown, path: string): string {
  if (typeof value !== "string") {
    throw new Error(`Invalid serialized state: "${path}" must be a string`);
  }
  return value;
}

function expectBoolean(value: unknown, path: string): boolean {
  if (typeof value !== "boolean") {
    throw new Error(`Invalid serialized state: "${path}" must be a boolean`);
  }
  return value;
}

function parseBody(value: unknown): Body {
  const rec = expectRecord(value, "body");
  if (!Array.isArray(rec.form)) {
    throw new Error('Invalid serialized state: "body.form" must be an array');
  }
  const form = rec.form.map((entry, idx) =>
    expectFiniteNumber(entry, `body.form[${idx}]`),
  );

  return {
    age: expectFiniteNumber(rec.age, "body.age"),
    vitality: expectFiniteNumber(rec.vitality, "body.vitality"),
    warmth: expectFiniteNumber(rec.warmth, "body.warmth"),
    tension: expectFiniteNumber(rec.tension, "body.tension"),
    curiosity: expectFiniteNumber(rec.curiosity, "body.curiosity"),
    coherence: expectFiniteNumber(rec.coherence, "body.coherence"),
    hue: expectFiniteNumber(rec.hue, "body.hue"),
    scale: expectFiniteNumber(rec.scale, "body.scale"),
    x: expectFiniteNumber(rec.x, "body.x"),
    y: expectFiniteNumber(rec.y, "body.y"),
    vx: expectFiniteNumber(rec.vx, "body.vx"),
    vy: expectFiniteNumber(rec.vy, "body.vy"),
    form,
  };
}

function parseField(value: unknown): Field {
  const rec = expectRecord(value, "field");
  let pressure: Field["pressure"] = null;

  if (rec.pressure !== null) {
    const p = expectRecord(rec.pressure, "field.pressure");
    pressure = {
      x: expectFiniteNumber(p.x, "field.pressure.x"),
      y: expectFiniteNumber(p.y, "field.pressure.y"),
      force: expectFiniteNumber(p.force, "field.pressure.force"),
    };
  }

  return {
    width: expectFiniteNumber(rec.width, "field.width"),
    height: expectFiniteNumber(rec.height, "field.height"),
    time: expectFiniteNumber(rec.time, "field.time"),
    noise: expectFiniteNumber(rec.noise, "field.noise"),
    drift: expectFiniteNumber(rec.drift, "field.drift"),
    pressure,
  };
}

function parseTrace(value: unknown): TraceEntry[] {
  if (!Array.isArray(value)) {
    throw new Error('Invalid serialized state: "trace" must be an array');
  }

  return value.map((item, idx) => {
    const rec = expectRecord(item, `trace[${idx}]`);
    return {
      at: expectFiniteNumber(rec.at, `trace[${idx}].at`),
      note: expectString(rec.note, `trace[${idx}].note`),
      source: expectString(rec.source, `trace[${idx}].source`),
    };
  });
}

function parseChannel(value: unknown): Stimulus[] {
  if (!Array.isArray(value)) {
    throw new Error('Invalid serialized state: "channel" must be an array');
  }

  return value.map((item, idx) => {
    const rec = expectRecord(item, `channel[${idx}]`);
    const stimulus: Stimulus = {
      kind: expectString(rec.kind, `channel[${idx}].kind`),
      intensity: expectFiniteNumber(rec.intensity, `channel[${idx}].intensity`),
      at: expectFiniteNumber(rec.at, `channel[${idx}].at`),
    };
    if (rec.payload !== undefined) {
      stimulus.payload = structuredClone(rec.payload);
    }
    return stimulus;
  });
}

function parseTendencies(value: unknown): SerializedTendency[] {
  if (!Array.isArray(value)) {
    throw new Error('Invalid serialized state: "tendencies" must be an array');
  }

  const seen = new Set<string>();
  return value.map((item, idx) => {
    const rec = expectRecord(item, `tendencies[${idx}]`);
    const id = expectString(rec.id, `tendencies[${idx}].id`);

    if (seen.has(id)) {
      throw new Error(
        `Invalid serialized state: duplicate tendency "${id}" at tendencies[${idx}]`,
      );
    }
    seen.add(id);

    if (id === "breath") {
      return {
        id: "breath",
        attachedAt: expectFiniteNumber(
          rec.attachedAt,
          `tendencies[${idx}].attachedAt`,
        ),
        lastNote: expectFiniteNumber(
          rec.lastNote,
          `tendencies[${idx}].lastNote`,
        ),
        lastTouchNote: expectFiniteNumber(
          rec.lastTouchNote,
          `tendencies[${idx}].lastTouchNote`,
        ),
      };
    }

    if (id === "echo-seed") {
      return {
        id: "echo-seed",
        attachedAt: expectFiniteNumber(
          rec.attachedAt,
          `tendencies[${idx}].attachedAt`,
        ),
        signalCount: expectNonNegativeInteger(
          rec.signalCount,
          `tendencies[${idx}].signalCount`,
        ),
        spawned: expectBoolean(rec.spawned, `tendencies[${idx}].spawned`),
      };
    }

    if (id === "echo") {
      return {
        id: "echo",
        attachedAt: expectFiniteNumber(
          rec.attachedAt,
          `tendencies[${idx}].attachedAt`,
        ),
      };
    }

    throw new Error(
      `Invalid serialized state: unsupported tendency "${id}" at tendencies[${idx}]`,
    );
  });
}

function serializeTendency(tendency: Tendency): SerializedTendency {
  if (isBreathTendency(tendency)) {
    const state = tendency.getState();
    return {
      id: "breath",
      attachedAt: expectFiniteNumber(state.attachedAt, "tendency.breath.attachedAt"),
      lastNote: expectFiniteNumber(state.lastNote, "tendency.breath.lastNote"),
      lastTouchNote: expectFiniteNumber(
        state.lastTouchNote,
        "tendency.breath.lastTouchNote",
      ),
    };
  }

  if (isEchoSeedTendency(tendency)) {
    const state = tendency.getState();
    return {
      id: "echo-seed",
      attachedAt: expectFiniteNumber(
        state.attachedAt,
        "tendency.echo-seed.attachedAt",
      ),
      signalCount: expectNonNegativeInteger(
        state.signalCount,
        "tendency.echo-seed.signalCount",
      ),
      spawned: expectBoolean(state.spawned, "tendency.echo-seed.spawned"),
    };
  }

  if (isEchoChildTendency(tendency)) {
    const state = tendency.getState();
    return {
      id: "echo",
      attachedAt: expectFiniteNumber(state.attachedAt, "tendency.echo.attachedAt"),
    };
  }

  throw new Error(`Cannot serialize unsupported tendency "${tendency.id}"`);
}

/**
 * Serialize a live SelfState into a versioned JSON string for checkpointing
 * and daily persistence.
 */
export function serialize(state: SelfState): string {
  const clock = expectFiniteNumber(state.clock, "clock");
  if (clock < 0) {
    throw new Error('Invalid state: "clock" must be non-negative');
  }

  const rngState =
    state.rng !== undefined
      ? expectUint32(state.rng.getState(), "rngState")
      : null;

  const snapshot: SerializedSelfState = {
    version: SERIALIZE_VERSION,
    body: parseBody(state.body),
    field: parseField(state.field),
    clock,
    rngState,
    trace: parseTrace(state.trace.list()),
    channel: parseChannel(state.channel.list()),
    tendencies: state.membrane.list().map(serializeTendency),
  };

  return JSON.stringify(snapshot);
}

/**
 * Deserialize a versioned JSON string back into a live SelfState with all
 * internal clocks, PRNG state, queues, trace entries, and tendencies restored.
 */
export function deserialize(json: string): SelfState {
  if (typeof json !== "string") {
    throw new Error("Invalid serialized state: input must be a JSON string");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(`Invalid JSON in serialized state: ${detail}`);
  }

  const root = expectRecord(parsed, "root");
  if (root.version !== SERIALIZE_VERSION) {
    throw new Error(
      `Unsupported serialized state version: ${String(root.version)} (expected ${SERIALIZE_VERSION})`,
    );
  }

  const clock = expectFiniteNumber(root.clock, "clock");
  if (clock < 0) {
    throw new Error('Invalid serialized state: "clock" must be non-negative');
  }

  let rngState: number | null;
  if (root.rngState === null) {
    rngState = null;
  } else {
    rngState = expectUint32(root.rngState, "rngState");
  }

  const body = parseBody(root.body);
  const field = parseField(root.field);
  const traceEntries = parseTrace(root.trace);
  const channelQueue = parseChannel(root.channel);
  const tendencies = parseTendencies(root.tendencies);

  const membrane = createMembrane();
  const rng = rngState !== null ? restoreRng(rngState) : undefined;

  let state: SelfState;
  const now = () => state.clock;
  const channel = createChannel(now, channelQueue);
  const trace = createTrace(now, traceEntries);

  state = {
    body,
    field,
    membrane,
    channel,
    trace,
    clock,
    ...(rng ? { rng } : {}),
  };

  for (const entry of tendencies) {
    if (entry.id === "breath") {
      membrane.attach(
        breathTendency({
          attachedAt: entry.attachedAt,
          lastNote: entry.lastNote,
          lastTouchNote: entry.lastTouchNote,
        }),
      );
    } else if (entry.id === "echo-seed") {
      membrane.attach(
        echoTendency({
          attachedAt: entry.attachedAt,
          signalCount: entry.signalCount,
          spawned: entry.spawned,
        }),
      );
    } else {
      membrane.attach(echoChildTendency(entry.attachedAt));
    }
  }

  return state;
}
