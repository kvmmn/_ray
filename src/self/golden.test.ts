import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { decodePng } from "../world/png";
import {
  compareFrames,
  GOLDEN_SCENARIOS,
  GOLDEN_THRESHOLDS,
  passesGoldenThresholds,
  renderGoldenScenario,
  type GoldenScenario,
} from "./golden/scenarios";
import { decodePngMeta } from "./png";

const GOLDEN_DIR = resolve("src", "self", "golden");

function isGoldenUpdateEnabled(): boolean {
  const env = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process?.env;
  return env?.UPDATE_GOLDEN === "1";
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function goldenPath(scenario: GoldenScenario): string {
  return resolve(GOLDEN_DIR, scenario.filename);
}

describe("Ray golden reference frames", () => {
  it("defines the three canonical scenarios with distinct visual states", () => {
    expect(GOLDEN_SCENARIOS.map((s) => s.id)).toEqual([
      "birth",
      "touched",
      "echo",
    ]);

    const rendered = GOLDEN_SCENARIOS.map((scenario) => {
      const { state, png } = renderGoldenScenario(scenario);
      const decoded = decodePng(png);
      return { scenario, state, png, decoded };
    });

    // Verify scenario-specific behavioral invariants
    const birth = rendered[0];
    const touched = rendered[1];
    const echo = rendered[2];

    expect(birth.state.membrane.list().map((t) => t.id)).toEqual([
      "breath",
      "echo-seed",
    ]);
    expect(touched.state.membrane.list().map((t) => t.id)).toEqual([
      "breath",
      "echo-seed",
    ]);
    expect(touched.state.body.tension).toBeGreaterThan(
      birth.state.body.tension,
    );
    expect(echo.state.membrane.list().some((t) => t.id === "echo")).toBe(true);

    // Every pair of reference scenarios must be visually distinct
    const pairs = [
      [birth, touched],
      [birth, echo],
      [touched, echo],
    ] as const;

    for (const [a, b] of pairs) {
      const diff = compareFrames(a.decoded.data, b.decoded.data, {
        width: a.decoded.width,
        height: a.decoded.height,
      });
      expect(diff.exact).toBe(false);
      expect(diff.mae).toBeGreaterThan(0.5);
    }
  });

  for (const scenario of GOLDEN_SCENARIOS) {
    it(`matches committed golden frame for "${scenario.id}" (${scenario.filename})`, () => {
      const { png: actualPng } = renderGoldenScenario(scenario);
      const refFile = goldenPath(scenario);

      if (isGoldenUpdateEnabled()) {
        mkdirSync(GOLDEN_DIR, { recursive: true });
        writeFileSync(refFile, actualPng);
      }

      if (!existsSync(refFile)) {
        throw new Error(
          `Missing golden reference frame: ${refFile}. ` +
            `Run "UPDATE_GOLDEN=1 node scripts/update-golden.mjs" to generate reference frames.`,
        );
      }

      const expectedPng = readFileSync(refFile);
      const actualMeta = decodePngMeta(actualPng);
      const expectedMeta = decodePngMeta(expectedPng);

      expect(actualMeta.width).toBe(scenario.width);
      expect(actualMeta.height).toBe(scenario.height);
      expect(expectedMeta.width).toBe(scenario.width);
      expect(expectedMeta.height).toBe(scenario.height);
      expect(expectedMeta.bitDepth).toBe(8);
      expect(expectedMeta.colorType).toBe(6);

      const actualDecoded = decodePng(actualPng);
      const expectedDecoded = decodePng(expectedPng);

      expect(actualDecoded.width).toBe(expectedDecoded.width);
      expect(actualDecoded.height).toBe(expectedDecoded.height);

      const metrics = compareFrames(actualDecoded.data, expectedDecoded.data, {
        width: expectedDecoded.width,
        height: expectedDecoded.height,
      });

      expect(metrics.mae).toBe(0);
      expect(metrics.mae).toBeLessThan(GOLDEN_THRESHOLDS.maxMae);
      expect(metrics.layoutCorr).toBeGreaterThan(
        GOLDEN_THRESHOLDS.minLayoutCorr,
      );
      expect(metrics.histSim).toBeGreaterThan(GOLDEN_THRESHOLDS.minHistSim);
      expect(metrics.exact).toBe(true);
      expect(passesGoldenThresholds(metrics)).toBe(true);
      expect(bytesEqual(actualPng, expectedPng)).toBe(true);
    });
  }
});

describe("compareFrames regression detection", () => {
  it("reports zero error and ~1.0 similarity for identical frames", () => {
    const birthScenario = GOLDEN_SCENARIOS[0];
    const { png } = renderGoldenScenario(birthScenario);
    const decoded = decodePng(png);

    const metrics = compareFrames(decoded.data, new Uint8Array(decoded.data), {
      width: decoded.width,
      height: decoded.height,
    });

    expect(metrics.exact).toBe(true);
    expect(metrics.mae).toBe(0);
    expect(metrics.rmse).toBe(0);
    expect(metrics.maxChannelDiff).toBe(0);
    expect(metrics.layoutCorr).toBeCloseTo(1, 9);
    expect(metrics.histSim).toBeCloseTo(1, 9);
    expect(passesGoldenThresholds(metrics)).toBe(true);
  });

  it("catches color/brightness perturbations and fails golden thresholds", () => {
    const birthScenario = GOLDEN_SCENARIOS[0];
    const { png } = renderGoldenScenario(birthScenario);
    const decoded = decodePng(png);

    // Perturb color channels across the entire frame (+16 red, -8 green, inverted band)
    const perturbed = new Uint8Array(decoded.data);
    for (let i = 0; i < perturbed.length; i += 4) {
      perturbed[i] = Math.min(255, perturbed[i] + 16);
      perturbed[i + 1] = Math.max(0, perturbed[i + 1] - 8);
    }

    const metrics = compareFrames(perturbed, decoded.data, {
      width: decoded.width,
      height: decoded.height,
    });

    expect(metrics.exact).toBe(false);
    expect(metrics.mae).toBeGreaterThan(GOLDEN_THRESHOLDS.maxMae);
    expect(metrics.histSim).toBeLessThan(GOLDEN_THRESHOLDS.minHistSim);
    expect(passesGoldenThresholds(metrics)).toBe(false);
  });

  it("catches spatial shifts (layout regression) even with identical histogram", () => {
    const birthScenario = GOLDEN_SCENARIOS[0];
    const { png } = renderGoldenScenario(birthScenario);
    const decoded = decodePng(png);

    // Shift the frame vertically by half its height — identical pixel histogram, broken layout
    const shifted = new Uint8Array(decoded.data.length);
    const rowBytes = decoded.width * 4;
    const halfRows = Math.floor(decoded.height / 2);
    for (let y = 0; y < decoded.height; y++) {
      const dstY = (y + halfRows) % decoded.height;
      shifted.set(
        decoded.data.subarray(y * rowBytes, (y + 1) * rowBytes),
        dstY * rowBytes,
      );
    }

    const metrics = compareFrames(shifted, decoded.data, {
      width: decoded.width,
      height: decoded.height,
    });

    expect(metrics.exact).toBe(false);
    expect(metrics.histSim).toBeCloseTo(1, 9);
    expect(metrics.layoutCorr).toBeLessThan(0.5);
    expect(passesGoldenThresholds(metrics)).toBe(false);
  });

  it("catches a blank/black frame regression", () => {
    const birthScenario = GOLDEN_SCENARIOS[0];
    const { png } = renderGoldenScenario(birthScenario);
    const decoded = decodePng(png);

    const blank = new Uint8Array(decoded.data.length);
    for (let i = 3; i < blank.length; i += 4) {
      blank[i] = 255;
    }

    const metrics = compareFrames(blank, decoded.data, {
      width: decoded.width,
      height: decoded.height,
    });

    expect(metrics.exact).toBe(false);
    expect(metrics.mae).toBeGreaterThan(GOLDEN_THRESHOLDS.maxMae);
    expect(metrics.layoutCorr).toBe(0);
    expect(passesGoldenThresholds(metrics)).toBe(false);
  });

  it("rejects mismatched buffer lengths", () => {
    expect(() =>
      compareFrames(new Uint8Array(16), new Uint8Array(20)),
    ).toThrow(RangeError);
  });
});
