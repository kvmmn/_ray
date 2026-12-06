import { describe, expect, it } from "vitest";
import { birthBody, soften } from "./body";

describe("birthBody", () => {
  it("returns finite numeric fields, bounded traits in [0, 1], and 12 form entries", () => {
    const body = birthBody();

    const numericFields = [
      body.age,
      body.vitality,
      body.warmth,
      body.tension,
      body.curiosity,
      body.coherence,
      body.hue,
      body.scale,
      body.x,
      body.y,
      body.vx,
      body.vy,
    ];
    for (const value of numericFields) {
      expect(Number.isFinite(value)).toBe(true);
    }

    const boundedTraits = [
      body.vitality,
      body.warmth,
      body.tension,
      body.curiosity,
      body.coherence,
    ];
    for (const trait of boundedTraits) {
      expect(trait).toBeGreaterThanOrEqual(0);
      expect(trait).toBeLessThanOrEqual(1);
    }

    expect(body.form).toHaveLength(12);
    for (const entry of body.form) {
      expect(Number.isFinite(entry)).toBe(true);
    }
  });
});

describe("soften", () => {
  it("returns the value when inside the default [0, 1] range", () => {
    expect(soften(0)).toBe(0);
    expect(soften(0.42)).toBe(0.42);
    expect(soften(1)).toBe(1);
  });

  it("clamps to the nearest bound outside the default [0, 1] range", () => {
    expect(soften(-0.5)).toBe(0);
    expect(soften(1.5)).toBe(1);
  });

  it("supports custom min and max bounds", () => {
    expect(soften(0.5, 0.12, 0.88)).toBe(0.5);
    expect(soften(0.05, 0.12, 0.88)).toBe(0.12);
    expect(soften(0.95, 0.12, 0.88)).toBe(0.88);
    expect(soften(-10, -5, 5)).toBe(-5);
    expect(soften(10, -5, 5)).toBe(5);
  });
});
