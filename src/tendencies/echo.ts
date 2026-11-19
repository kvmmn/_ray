import type { Tendency } from "../ray/types";

/**
 * Regenerative seed: under enough curiosity + signal residue,
 * a new tendency may appear — not planned, just grown.
 */
export function echoTendency(): Tendency {
  let signalCount = 0;
  let spawned = false;

  return {
    id: "echo-seed",
    attachedAt: performance.now(),

    sense(ctx) {
      signalCount += ctx.ask("signal").length;
    },

    regenerate(ctx) {
      if (spawned) return;
      if (signalCount < 3 || ctx.body.curiosity < 0.72) return;

      spawned = true;
      ctx.trace("something new begins to form", "echo");

      return {
        id: "echo",
        attachedAt: performance.now(),
        integrate(inner) {
          const pulse = Math.sin(inner.field.time * 2.2) * 0.5 + 0.5;
          inner.body.hue = (inner.body.hue + pulse * 0.15) % 360;
          inner.body.coherence = Math.min(
            1,
            inner.body.coherence + (pulse - 0.5) * 0.01,
          );
        },
        express({ ctx2d, body, field }) {
          const cx = body.x * field.width;
          const cy = body.y * field.height;
          const r = Math.min(field.width, field.height) * 0.16 * body.scale;
          const alpha = 0.05 + body.curiosity * 0.08;
          ctx2d.beginPath();
          ctx2d.arc(cx, cy, r * (1.4 + 0.2 * Math.sin(field.time * 1.5)), 0, Math.PI * 2);
          ctx2d.strokeStyle = `hsla(${body.hue + 40}, 40%, 70%, ${alpha})`;
          ctx2d.lineWidth = 1;
          ctx2d.stroke();
        },
      };
    },
  };
}
