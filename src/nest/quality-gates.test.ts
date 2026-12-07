import {
  mkdirSync,
  mkdtempSync,
  writeFileSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { encodePng } from "../self/png";
import { createLifeState } from "./state";
import {
  checkBody,
  runQualityGates,
  runQualityGatesFromLifeState,
  unpublishDailyMedia,
} from "./quality-gates";
import { renderDailyVideo } from "../render/daily-video";
import { renderDailyFrame } from "../render/daily-frame";

describe("checkBody", () => {
  it("fails when vitality is out of range", () => {
    const state = createLifeState();
    state.body.vitality = 1.5;
    const checks = checkBody(state.body);
    expect(checks.some((c) => c.id === "body.vitality" && !c.ok)).toBe(true);
  });
});

describe("runQualityGates", () => {
  it("passes a healthy LifeState without media", () => {
    const state = createLifeState();
    const report = runQualityGatesFromLifeState(state);
    expect(report.ok).toBe(true);
    expect(report.checks.every((c) => c.ok)).toBe(true);
  });

  it("fails invalid body even without media", () => {
    const state = createLifeState();
    state.body.coherence = -0.2;
    const report = runQualityGatesFromLifeState(state);
    expect(report.ok).toBe(false);
  });

  it("fails unknown inner genes", () => {
    const state = createLifeState();
    state.genome.inner.genes = ["NOTAREALGENE999"];
    const report = runQualityGates({
      body: state.body,
      genome: state.genome,
    });
    expect(report.ok).toBe(false);
    expect(report.checks.some((c) => c.id === "inner.vocab" && !c.ok)).toBe(
      true,
    );
  });

  it("passes with real pale-shelf still+video; unpublish removes media", () => {
    const dir = mkdtempSync(join(tmpdir(), "ray-gates-"));
    const framesDir = join(dir, "frames");
    const date = "2026-12-07";
    mkdirSync(framesDir, { recursive: true });

    renderDailyFrame({
      mediumId: "pale-shelf",
      outDir: framesDir,
      date,
      useEngine: false,
      seed: "gates",
      steps: 4,
    });
    renderDailyVideo({
      mediumId: "pale-shelf",
      outDir: framesDir,
      date,
      useEngine: false,
      seed: "gates",
      steps: 4,
      fps: 12,
      seconds: 2,
      stepsPerFrame: 1,
    });

    const state = createLifeState();
    const report = runQualityGatesFromLifeState(state, {
      framesDir,
      date,
      expectedVideoSeconds: 2,
    });
    expect(report.ok).toBe(true);

    // Deliberately black still → fail
    const black = new Uint8Array(64 * 64 * 4);
    for (let i = 3; i < black.length; i += 4) black[i] = 255;
    writeFileSync(join(framesDir, `${date}.png`), encodePng(64, 64, black));
    const bad = runQualityGatesFromLifeState(state, {
      framesDir,
      date,
      expectedVideoSeconds: 2,
    });
    expect(bad.ok).toBe(false);
    expect(bad.checks.some((c) => c.id === "still.luma" && !c.ok)).toBe(true);

    const removed = unpublishDailyMedia(framesDir, date);
    expect(removed.length).toBeGreaterThan(0);
    expect(existsSync(join(framesDir, `${date}.png`))).toBe(false);
    expect(existsSync(join(framesDir, "latest.mp4"))).toBe(false);
  }, 120_000);
});
