import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { encodePng } from "../self/png";
import { renderFrame } from "../self/snapshot";
import { step } from "../self/step";
import {
  prepareDailyScene,
  utcDateStamp,
  type DailyFrameOptions,
} from "./daily-frame";

export const DEFAULT_VIDEO_FPS = 12;
/** Target length in seconds (acceptance: a few seconds). */
export const DEFAULT_VIDEO_SECONDS = 4;
/** Mean 8-bit luma must stay above this (no near-black clips). */
export const MIN_MEAN_LUMA = 12;

export type DailyVideoOptions = Omit<DailyFrameOptions, "outDir"> & {
  outDir: string;
  fps?: number;
  seconds?: number;
  /** Soft-sim steps between captured frames (default 2). */
  stepsPerFrame?: number;
  /** Keep the PNG sequence on disk (default false). */
  keepSequence?: boolean;
};

export type DailyVideoResult = {
  mediumId: string;
  width: number;
  height: number;
  fps: number;
  frameCount: number;
  durationSeconds: number;
  meanLuma: number;
  datedPath: string;
  latestPath: string;
  bytes: number;
  usedEngine: boolean;
};

/** Rec.709-ish mean luma over an RGBA buffer (0..255). */
export function meanLuma(rgba: Uint8Array): number {
  const pixels = rgba.length / 4;
  if (pixels <= 0) return 0;
  let sum = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    sum +=
      0.2126 * rgba[i]! + 0.7152 * rgba[i + 1]! + 0.0722 * rgba[i + 2]!;
  }
  return sum / pixels;
}

export function probeDurationSeconds(videoPath: string): number {
  const result = spawnSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "csv=p=0",
      videoPath,
    ],
    { encoding: "utf8" },
  );
  if (result.status !== 0) {
    const err =
      typeof result.stderr === "string" ? result.stderr.trim() : "ffprobe failed";
    throw new Error(err);
  }
  const raw = typeof result.stdout === "string" ? result.stdout.trim() : "";
  const seconds = Number(raw);
  if (!Number.isFinite(seconds) || seconds <= 0) {
    throw new Error(`ffprobe returned invalid duration: ${raw}`);
  }
  return seconds;
}

function ensureEven(n: number): number {
  return n % 2 === 0 ? n : n + 1;
}

function runFfmpeg(sequencePattern: string, outPath: string, fps: number): void {
  const result = spawnSync(
    "ffmpeg",
    [
      "-y",
      "-hide_banner",
      "-loglevel",
      "error",
      "-framerate",
      String(fps),
      "-i",
      sequencePattern,
      "-vf",
      "pad=ceil(iw/2)*2:ceil(ih/2)*2",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      outPath,
    ],
    { encoding: "utf8" },
  );
  if (result.status !== 0) {
    const err =
      typeof result.stderr === "string" ? result.stderr.trim() : "ffmpeg failed";
    throw new Error(err);
  }
  if (!existsSync(outPath)) {
    throw new Error(`ffmpeg did not write ${outPath}`);
  }
}

/**
 * Soft-clock sequence of Medium + Ray → short H.264 mp4 under outDir.
 */
export function renderDailyVideo(options: DailyVideoOptions): DailyVideoResult {
  if (!options.outDir.trim()) {
    throw new RangeError("outDir must be non-empty");
  }

  const fps = options.fps ?? DEFAULT_VIDEO_FPS;
  const seconds = options.seconds ?? DEFAULT_VIDEO_SECONDS;
  const stepsPerFrame = options.stepsPerFrame ?? 2;
  if (!Number.isInteger(fps) || fps < 1) {
    throw new RangeError(`fps must be a positive integer, got ${fps}`);
  }
  if (!Number.isFinite(seconds) || seconds <= 0) {
    throw new RangeError(`seconds must be > 0, got ${seconds}`);
  }

  const frameCount = Math.max(1, Math.round(fps * seconds));
  const scene = prepareDailyScene(options);
  const { mediumId, width, height, background, usedEngine, self } = scene;

  const seqDir = mkdtempSync(join(tmpdir(), "ray-daily-vid-"));
  let lumaSum = 0;

  try {
    for (let i = 0; i < frameCount; i += 1) {
      const rgba = renderFrame(self, { width, height, background });
      lumaSum += meanLuma(rgba);
      const png = encodePng(width, height, rgba);
      const name = `frame-${String(i).padStart(4, "0")}.png`;
      writeFileSync(join(seqDir, name), png);
      for (let s = 0; s < stepsPerFrame; s += 1) {
        step(self, 1 / 60);
      }
    }

    const mean = lumaSum / frameCount;
    if (mean < MIN_MEAN_LUMA) {
      throw new Error(
        `daily video too dark: mean luma ${mean.toFixed(2)} < ${MIN_MEAN_LUMA}`,
      );
    }

    const date = options.date ?? utcDateStamp();
    mkdirSync(options.outDir, { recursive: true });
    const datedPath = join(options.outDir, `${date}.mp4`);
    const latestPath = join(options.outDir, "latest.mp4");
    const pattern = join(seqDir, "frame-%04d.png");
    runFfmpeg(pattern, datedPath, fps);
    writeFileSync(latestPath, readFileSync(datedPath));

    const durationSeconds = probeDurationSeconds(datedPath);
    const expected = frameCount / fps;
    if (Math.abs(durationSeconds - expected) > 0.35) {
      throw new Error(
        `duration ${durationSeconds.toFixed(3)}s not near expected ${expected.toFixed(3)}s`,
      );
    }

    return {
      mediumId,
      width: ensureEven(width),
      height: ensureEven(height),
      fps,
      frameCount,
      durationSeconds,
      meanLuma: mean,
      datedPath,
      latestPath,
      bytes: readFileSync(datedPath).byteLength,
      usedEngine,
    };
  } finally {
    if (!options.keepSequence) {
      rmSync(seqDir, { recursive: true, force: true });
    }
  }
}
