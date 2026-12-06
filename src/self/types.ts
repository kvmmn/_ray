/** Soft stimulus from outside — human, field, or future strange sources. */
export type Stimulus = {
  kind: string;
  intensity: number;
  at: number;
  payload?: unknown;
};

/** Residue of becoming — not a goal log, just what happened. */
export type TraceEntry = {
  at: number;
  note: string;
  source: string;
};

/** Mutable living matter. Tendencies may reshape this freely. */
export type Body = {
  age: number;
  vitality: number;
  warmth: number;
  tension: number;
  curiosity: number;
  coherence: number;
  hue: number;
  scale: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  form: number[];
};

/** The digital surround — coordinates can mean anything later. */
export type Field = {
  width: number;
  height: number;
  time: number;
  noise: number;
  drift: number;
  pressure: { x: number; y: number; force: number } | null;
};

export type PulseContext = {
  dt: number;
  body: Body;
  field: Field;
  stimuli: Stimulus[];
  rng: () => number;
  trace: (note: string, source?: string) => void;
  ask: (kind: string) => Stimulus[];
};

/**
 * A tendency is not a rulebook entry.
 * It is a local way of becoming that can attach, mutate, or leave.
 */
export type Tendency = {
  id: string;
  attachedAt: number;
  sense?: (ctx: PulseContext) => void;
  integrate?: (ctx: PulseContext) => void;
  express?: (ctx: PulseContext & { ctx2d: CanvasRenderingContext2D }) => void;
  regenerate?: (ctx: PulseContext) => Tendency | Tendency[] | void;
};
