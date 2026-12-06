import type { Tendency } from "../types";

export type EchoSeedTendencyState = {
  attachedAt: number;
  signalCount: number;
  spawned: boolean;
};

export type EchoSeedTendency = Tendency & {
  getState: () => EchoSeedTendencyState;
};

export type EchoChildTendencyState = {
  attachedAt: number;
};

export type EchoChildTendency = Tendency & {
  getState: () => EchoChildTendencyState;
};

export function isEchoSeedTendency(
  tendency: Tendency,
): tendency is EchoSeedTendency {
  return (
    tendency.id === "echo-seed" &&
    typeof (tendency as Partial<EchoSeedTendency>).getState === "function"
  );
}

export function isEchoChildTendency(
  tendency: Tendency,
): tendency is EchoChildTendency {
  return (
    tendency.id === "echo" &&
    typeof (tendency as Partial<EchoChildTendency>).getState === "function"
  );
}

/** Spawned echo tendency grown from echo-seed under sufficient curiosity and signals. */
export function echoChildTendency(attachedAt = 0): EchoChildTendency {
  return {
    id: "echo",
    attachedAt,
    getState() {
      return { attachedAt };
    },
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
}

/**
 * Regenerative seed: under enough curiosity + signal residue,
 * a new tendency may appear — not planned, just grown.
 */
export function echoTendency(
  options: number | Partial<EchoSeedTendencyState> = 0,
): EchoSeedTendency {
  const attachedAt =
    typeof options === "number" ? options : (options.attachedAt ?? 0);
  let signalCount =
    typeof options === "number" ? 0 : (options.signalCount ?? 0);
  let spawned =
    typeof options === "number" ? false : (options.spawned ?? false);

  return {
    id: "echo-seed",
    attachedAt,

    getState() {
      return { attachedAt, signalCount, spawned };
    },

    sense(ctx) {
      signalCount += ctx.ask("signal").length;
    },

    regenerate(ctx) {
      if (spawned) return;
      if (signalCount < 3 || ctx.body.curiosity < 0.72) return;

      spawned = true;
      ctx.trace("something new begins to form", "echo");

      return echoChildTendency(ctx.field.time);
    },
  };
}
