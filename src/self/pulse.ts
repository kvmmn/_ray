import { step, type SelfState } from "./step";
import type { Body, Field, Stimulus } from "./types";

export type PulseLoop = {
  start: () => void;
  stop: () => void;
  now: () => number;
};

/**
 * Life loop without destiny:
 * sense → fold → express → leave residue → maybe regenerate.
 */
export function createPulse(opts: {
  state: SelfState;
  rng?: () => number;
  onFrame: (ctx: {
    dt: number;
    body: Body;
    field: Field;
    stimuli: Stimulus[];
    rng: () => number;
  }) => void;
}): PulseLoop {
  const { state, onFrame } = opts;
  const rng = opts.rng ?? Math.random;
  let running = false;
  let frame = 0;
  let last = 0;

  const tick = (t: number) => {
    if (!running) return;
    if (!last) last = t;
    const rawDt = (t - last) / 1000;
    last = t;

    const { dt, stimuli } = step(state, rawDt, rng);
    onFrame({ dt, body: state.body, field: state.field, stimuli, rng });

    frame = requestAnimationFrame(tick);
  };

  return {
    start() {
      if (running) return;
      running = true;
      last = 0;
      frame = requestAnimationFrame(tick);
      state.trace.push("pulse begins", "germ");
    },
    stop() {
      running = false;
      cancelAnimationFrame(frame);
      state.trace.push("pulse rests", "germ");
    },
    now: () => state.clock,
  };
}
