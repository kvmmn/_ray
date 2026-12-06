import { advanceField } from "./field";
import type { Channel } from "./channel";
import type { Membrane } from "./membrane";
import type { Trace } from "./trace";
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
  body: Body;
  field: Field;
  membrane: Membrane;
  channel: Channel;
  trace: Trace;
  onFrame: (ctx: {
    dt: number;
    body: Body;
    field: Field;
    stimuli: Stimulus[];
  }) => void;
}): PulseLoop {
  let running = false;
  let frame = 0;
  let last = 0;
  let clock = 0;

  const tick = (t: number) => {
    if (!running) return;
    if (!last) last = t;
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    clock += dt;

    advanceField(opts.field, dt);
    opts.body.age += dt;

    const stimuli = opts.channel.drain();
    const ctx = {
      dt,
      body: opts.body,
      field: opts.field,
      stimuli,
      trace: (note: string, source = "ray") => opts.trace.push(note, source),
      ask: (kind: string) => stimuli.filter((s) => s.kind === kind),
    };

    opts.membrane.pulse(ctx);
    opts.onFrame({ dt, body: opts.body, field: opts.field, stimuli });

    frame = requestAnimationFrame(tick);
  };

  return {
    start() {
      if (running) return;
      running = true;
      last = 0;
      frame = requestAnimationFrame(tick);
      opts.trace.push("pulse begins", "germ");
    },
    stop() {
      running = false;
      cancelAnimationFrame(frame);
      opts.trace.push("pulse rests", "germ");
    },
    now: () => clock,
  };
}
