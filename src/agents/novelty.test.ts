import { describe, expect, it } from "vitest";
import {
  computeNovelty,
  noveltyFromSignalFields,
  NOVELTY_THRESHOLD,
} from "./novelty";

describe("novelty criterion (P3-3)", () => {
  it("scores a strong multi-dimensional anomaly as novel", () => {
    const result = computeNovelty({
      dimensions: {
        spatial: 0.9,
        spectral: 0.85,
        power: 0.95,
        modulation: 0.8,
        texture: 0.7,
      },
      backgroundFit: 0.05,
      selfInterference: 0,
    });

    expect(result.score).toBeGreaterThanOrEqual(NOVELTY_THRESHOLD);
    expect(result.isNovel).toBe(true);
  });

  it("rejects cues that match the Medium natural background", () => {
    const result = computeNovelty({
      dimensions: {
        spatial: 0.6,
        spectral: 0.5,
        power: 0.55,
        modulation: 0.4,
        texture: 0.45,
      },
      backgroundFit: 0.95,
      selfInterference: 0,
    });

    expect(result.isNovel).toBe(false);
    expect(result.score).toBeLessThan(NOVELTY_THRESHOLD);
  });

  it("rejects Ray's own trace as self-interference", () => {
    const clean = computeNovelty({
      dimensions: {
        spatial: 0.8,
        spectral: 0.8,
        power: 0.8,
        modulation: 0.8,
        texture: 0.8,
      },
      selfInterference: 0,
    });
    const tainted = computeNovelty({
      dimensions: {
        spatial: 0.8,
        spectral: 0.8,
        power: 0.8,
        modulation: 0.8,
        texture: 0.8,
      },
      selfInterference: 1,
    });

    expect(clean.isNovel).toBe(true);
    expect(tainted.score).toBe(0);
    expect(tainted.isNovel).toBe(false);
  });

  it("bridges Surveyor strength/novelty fields into the criterion", () => {
    const novel = noveltyFromSignalFields({ strength: 0.9, novelty: 0.85 });
    const dull = noveltyFromSignalFields({ strength: 0.2, novelty: 0.1 });

    expect(novel.isNovel).toBe(true);
    expect(dull.isNovel).toBe(false);
  });
});
