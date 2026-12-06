import type { Body } from "./types";

export function birthBody(): Body {
  const form = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return 0.55 + 0.2 * Math.sin(a * 3) + 0.08 * Math.cos(a * 5);
  });

  return {
    age: 0,
    vitality: 0.62,
    warmth: 0.48,
    tension: 0.18,
    curiosity: 0.55,
    coherence: 0.7,
    hue: 28,
    scale: 1,
    x: 0.5,
    y: 0.5,
    vx: 0,
    vy: 0,
    form,
  };
}

export function soften(value: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, value));
}
