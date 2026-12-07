import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_VIDEO_FPS,
  meanLuma,
  probeDurationSeconds,
  renderDailyVideo,
} from "./daily-video";

describe("meanLuma", () => {
  it("is ~0 for black and higher for white", () => {
    const black = new Uint8Array([0, 0, 0, 255, 0, 0, 0, 255]);
    const white = new Uint8Array([255, 255, 255, 255, 255, 255, 255, 255]);
    expect(meanLuma(black)).toBeLessThan(1);
    expect(meanLuma(white)).toBeGreaterThan(250);
  });
});

describe("renderDailyVideo", () => {
  it("writes a non-black mp4 of expected duration", () => {
    const dir = mkdtempSync(join(tmpdir(), "ray-vid-"));
    const archiveDir = join(dir, "events");
    const outDir = join(dir, "frames");
    mkdirSync(archiveDir, { recursive: true });
    writeFileSync(
      join(archiveDir, "events.jsonl"),
      `${JSON.stringify({
        id: "hb-1",
        at: "2026-12-07T00:00:00.000Z",
        kind: "heartbeat",
        mediumId: "pale-shelf",
        day: 2,
        deaths: 0,
      })}\n`,
    );

    const fps = DEFAULT_VIDEO_FPS;
    const seconds = 2;
    const result = renderDailyVideo({
      archiveDir,
      outDir,
      date: "2026-12-07",
      useEngine: false,
      seed: "test-video",
      steps: 4,
      fps,
      seconds,
      stepsPerFrame: 1,
    });

    expect(result.mediumId).toBe("pale-shelf");
    expect(result.frameCount).toBe(fps * seconds);
    expect(result.meanLuma).toBeGreaterThan(12);
    expect(result.bytes).toBeGreaterThan(500);

    const dated = readFileSync(result.datedPath);
    const latest = readFileSync(result.latestPath);
    expect(dated.byteLength).toBe(latest.byteLength);

    const dur = probeDurationSeconds(result.datedPath);
    expect(dur).toBeGreaterThan(1.5);
    expect(dur).toBeLessThan(2.6);
  }, 120_000);
});
