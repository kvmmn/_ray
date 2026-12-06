import { soften } from "../body";
import type { Tendency } from "../types";

export type BreathTendencyState = {
  attachedAt: number;
  lastNote: number;
  lastTouchNote: number;
};

export type BreathTendency = Tendency & {
  getState: () => BreathTendencyState;
};

export function isBreathTendency(tendency: Tendency): tendency is BreathTendency {
  return (
    tendency.id === "breath" &&
    typeof (tendency as Partial<BreathTendency>).getState === "function"
  );
}

/** First innate tendency — residue of birth, not a law. */
export function breathTendency(
  options: number | Partial<BreathTendencyState> = 0,
): BreathTendency {
  const attachedAt =
    typeof options === "number" ? options : (options.attachedAt ?? 0);
  let lastNote =
    typeof options === "number" ? 0 : (options.lastNote ?? 0);
  let lastTouchNote =
    typeof options === "number" ? 0 : (options.lastTouchNote ?? 0);

  return {
    id: "breath",
    attachedAt,

    getState() {
      return { attachedAt, lastNote, lastTouchNote };
    },

    sense(ctx) {
      for (const s of ctx.stimuli) {
        if (s.kind === "touch") {
          ctx.body.tension = soften(ctx.body.tension + s.intensity * 0.35);
          ctx.body.curiosity = soften(ctx.body.curiosity + s.intensity * 0.2);
          ctx.body.warmth = soften(ctx.body.warmth + s.intensity * 0.12);
          if (ctx.field.pressure) {
            ctx.body.vx += (ctx.field.pressure.x - ctx.body.x) * s.intensity * 0.8;
            ctx.body.vy += (ctx.field.pressure.y - ctx.body.y) * s.intensity * 0.8;
          }
          if (ctx.field.time - lastTouchNote > 0.8) {
            lastTouchNote = ctx.field.time;
            ctx.trace("touched — tension rises", "breath");
          }
        }

        if (s.kind === "signal") {
          const text = String(s.payload ?? "");
          const heat = Math.min(1, text.length / 24);
          ctx.body.warmth = soften(ctx.body.warmth + 0.08 + heat * 0.15);
          ctx.body.hue = (ctx.body.hue + 8 + heat * 20) % 360;
          ctx.body.curiosity = soften(ctx.body.curiosity + 0.1);
          ctx.trace(`signal folds in: “${text.slice(0, 40)}”`, "breath");
        }
      }
    },

    integrate(ctx) {
      const { body, field, dt } = ctx;
      const inhale = 0.5 + 0.5 * Math.sin(field.time * (0.9 + body.vitality * 0.4));

      body.scale += (0.92 + inhale * 0.18 + body.warmth * 0.08 - body.scale) * 0.08;
      body.vitality = soften(body.vitality + (inhale - 0.5) * 0.02 - body.tension * 0.01 * dt);
      body.tension = soften(body.tension * Math.pow(0.35, dt));
      body.coherence = soften(body.coherence + (0.68 + body.vitality * 0.2 - body.coherence) * 0.03);

      // Soft drift through the field — no destination
      body.vx += Math.sin(field.time * 0.31 + body.curiosity) * 0.0008 * body.curiosity;
      body.vy += Math.cos(field.time * 0.27 + body.warmth) * 0.0008 * body.curiosity;
      if (field.pressure) {
        body.vx += (field.pressure.x - body.x) * field.pressure.force * 0.015;
        body.vy += (field.pressure.y - body.y) * field.pressure.force * 0.015;
      }

      body.x = soften(body.x + body.vx * dt * 60, 0.12, 0.88);
      body.y = soften(body.y + body.vy * dt * 60, 0.12, 0.88);
      body.vx *= Math.pow(0.08, dt);
      body.vy *= Math.pow(0.08, dt);

      // Living edge — form slowly reshapes itself
      for (let i = 0; i < body.form.length; i++) {
        const target =
          0.5 +
          0.22 * Math.sin(field.time * 0.6 + i * 0.9) +
          0.1 * Math.cos(field.time * 1.1 + i * 1.4) * body.curiosity +
          body.tension * 0.12 * Math.sin(i + field.time * 3);
        body.form[i] += (target - body.form[i]) * (0.04 + body.vitality * 0.03);
      }

      if (field.time - lastNote > 11 + (1 - body.curiosity) * 8) {
        lastNote = field.time;
        ctx.trace("still becoming", "breath");
      }
    },
  };
}
