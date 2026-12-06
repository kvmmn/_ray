import { birthBody } from "./body";
import { createChannel, type Channel } from "./channel";
import { advanceField, createField } from "./field";
import { createMembrane, type Membrane } from "./membrane";
import { createRng, type Rng, type SeededRng } from "./rng";
import { breathTendency } from "./tendencies/breath";
import { echoTendency } from "./tendencies/echo";
import { createTrace, type Trace } from "./trace";
import type { Body, Field, Stimulus } from "./types";

export type SelfState = {
  body: Body;
  field: Field;
  membrane: Membrane;
  channel: Channel;
  trace: Trace;
  clock: number;
  rng?: SeededRng;
};

export type StepResult = {
  dt: number;
  stimuli: Stimulus[];
};

const MAX_DT = 0.05;

export function createSelfState(opts?: {
  width?: number;
  height?: number;
  seed?: number | string;
}): SelfState {
  const body = birthBody();
  const field = createField(opts?.width ?? 1, opts?.height ?? 1);
  const membrane = createMembrane();
  const rng = opts?.seed !== undefined ? createRng(opts.seed) : undefined;

  let state: SelfState;
  const now = () => state.clock;
  const channel = createChannel(now);
  const trace = createTrace(now);

  state = {
    body,
    field,
    membrane,
    channel,
    trace,
    clock: 0,
    ...(rng ? { rng } : {}),
  };

  membrane.attach(breathTendency(state.clock));
  membrane.attach(echoTendency(state.clock));
  trace.push("Ray germinates", "germ");

  return state;
}

/**
 * Pure simulation tick — runs in Node or browser without DOM, canvas, or rAF.
 * Clamps dt, advances field/body/clock, drains channel stimuli, and pulses the membrane.
 */
export function step(
  state: SelfState,
  dt: number,
  rng: Rng = state.rng ?? Math.random,
): StepResult {
  const stepDt = Number.isNaN(dt) ? 0 : Math.min(MAX_DT, Math.max(0, dt));
  state.clock += stepDt;

  advanceField(state.field, stepDt);
  state.body.age += stepDt;

  const stimuli = state.channel.drain();
  state.membrane.pulse({
    dt: stepDt,
    body: state.body,
    field: state.field,
    stimuli,
    rng,
    trace: (note: string, source = "ray") => state.trace.push(note, source),
    ask: (kind: string) => stimuli.filter((s) => s.kind === kind),
  });

  return { dt: stepDt, stimuli };
}
