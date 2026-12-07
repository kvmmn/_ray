import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { readJsonl } from "../archive/jsonl";
import type { ArchiveEvent } from "../archive/types";
import { renderFrame, renderSnapshotPng } from "../self/snapshot";
import { encodePng } from "../self/png";
import { createSelfState, step } from "../self/step";
import type { Body } from "../self/types";
import { loadWorld } from "../world/loader";
import { decodePng } from "../world/png";
import { buildMediumRules } from "../world/rules";
import type { LoadedWorld } from "../world/types";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const ENGINE_BIN = join(REPO_ROOT, "engine", "bin", "ray-render");

export type DailyFrameOptions = {
  /** Explicit Medium id; otherwise taken from the archive. */
  mediumId?: string;
  /** Directory with events.jsonl (from runDay / life branch). */
  archiveDir?: string;
  /** Direct path to events.jsonl. */
  eventsPath?: string;
  /** Output directory (life/frames). */
  outDir: string;
  /** UTC calendar day stamp YYYY-MM-DD (default: today UTC). */
  date?: string;
  /** Prefer SDF engine re-render when available (default true). */
  useEngine?: boolean;
  worldsDir?: string;
  seed?: string | number;
  /** Soft-sim steps before painting Ray (default 24). */
  steps?: number;
  /** Optional body overlay (e.g. from LifeState). */
  body?: Body;
};

export type DailyFrameResult = {
  mediumId: string;
  width: number;
  height: number;
  datedPath: string;
  latestPath: string;
  bytes: number;
  usedEngine: boolean;
};

function utcDateStamp(d = new Date()): string {
  return d.toISOString().slice(0, 10);
}

/** Last known medium from archive events (heartbeat / turn_enter). */
export function mediumIdFromEvents(events: ArchiveEvent[]): string | null {
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const e = events[i]!;
    if (
      (e.kind === "heartbeat" || e.kind === "turn_enter" || e.kind === "contact") &&
      e.mediumId
    ) {
      return e.mediumId;
    }
  }
  return null;
}

function loadEvents(options: DailyFrameOptions): ArchiveEvent[] {
  const path =
    options.eventsPath ??
    (options.archiveDir ? join(options.archiveDir, "events.jsonl") : null);
  if (!path || !existsSync(path)) return [];
  return readJsonl(path);
}

function forceArgsFromWorld(world: LoadedWorld, body?: Body): string[] {
  const forces = world.manifest?.forces;
  const args: string[] = [];
  if (forces) {
    args.push(
      "--vitality",
      String(body?.vitality ?? forces.vitality),
      "--warmth",
      String(body?.warmth ?? forces.warmth),
      "--tension",
      String(body?.tension ?? forces.tension),
      "--erosion",
      String(forces.erosion),
      "--coherence",
      String(body?.coherence ?? forces.coherence),
    );
  } else if (body) {
    args.push(
      "--vitality",
      String(body.vitality),
      "--warmth",
      String(body.warmth),
      "--tension",
      String(body.tension),
      "--coherence",
      String(body.coherence),
    );
  }
  return args;
}

function renderWorldWithEngine(
  mediumId: string,
  world: LoadedWorld,
  outPng: string,
  body?: Body,
): boolean {
  if (!existsSync(ENGINE_BIN)) return false;
  if (world.medium.kind !== "model" || !world.manifest) return false;

  const args = [
    join(REPO_ROOT, "tools", "render.py"),
    mediumId,
    "-o",
    outPng,
    "--ssaa",
    "1",
    "--shadow",
    "512",
  ];
  args.push(...forceArgsFromWorld(world, body));

  const result = spawnSync("python3", args, {
    cwd: REPO_ROOT,
    encoding: "utf8",
  });
  if (result.status !== 0) {
    const errText =
      typeof result.stderr === "string" ? result.stderr : "";
    const outText =
      typeof result.stdout === "string" ? result.stdout : "";
    const detail = (errText || outText).trim();
    throw new Error(
      `tools/render.py failed (status ${result.status}): ${detail || "no output"}`,
    );
  }
  return existsSync(outPng);
}

export type DailyScene = {
  mediumId: string;
  width: number;
  height: number;
  background: Uint8Array;
  usedEngine: boolean;
  /** Warm SelfState ready for further stepping / frames. */
  self: ReturnType<typeof createSelfState>;
};

/** Resolve Medium backdrop + warmed Ray (shared by still + video). */
export function prepareDailyScene(
  options: Omit<DailyFrameOptions, "outDir"> & { outDir?: string },
): DailyScene {
  const events = loadEvents(options as DailyFrameOptions);
  const mediumId =
    options.mediumId?.trim() ||
    mediumIdFromEvents(events) ||
    "crimson-reef";

  const world = loadWorld(mediumId, {
    worldsDir: options.worldsDir ?? join(REPO_ROOT, "worlds"),
  });

  const useEngine = options.useEngine !== false;
  let width = world.surface.width;
  let height = world.surface.height;
  let background = new Uint8Array(world.surface.data);
  let usedEngine = false;

  if (useEngine) {
    const tmpDir = join(REPO_ROOT, "tmp");
    mkdirSync(tmpDir, { recursive: true });
    const tmpPng = join(tmpDir, `daily-world-${mediumId}.png`);
    try {
      usedEngine = renderWorldWithEngine(
        mediumId,
        world,
        tmpPng,
        options.body,
      );
      if (usedEngine) {
        const decoded = decodePng(new Uint8Array(readFileSync(tmpPng)));
        background = new Uint8Array(decoded.data);
        width = decoded.width;
        height = decoded.height;
      }
    } catch (err) {
      usedEngine = false;
      background = new Uint8Array(world.surface.data);
      width = world.surface.width;
      height = world.surface.height;
      if (process.env.RAY_DAILY_STRICT === "1") throw err;
      console.warn(
        `[daily-frame] engine render failed, using surface.png: ${
          err instanceof Error ? err.message : err
        }`,
      );
    }
  }

  if (background.length !== width * height * 4) {
    throw new RangeError(
      `background size mismatch for ${mediumId}: ${background.length} vs ${width}x${height}`,
    );
  }

  const self = createSelfState({
    width,
    height,
    seed: options.seed ?? `daily-${mediumId}`,
  });
  if (options.body) {
    Object.assign(self.body, options.body);
  } else {
    const forces = world.manifest?.forces;
    if (forces) {
      self.body.vitality = forces.vitality;
      self.body.warmth = forces.warmth;
      self.body.tension = forces.tension;
      self.body.coherence = forces.coherence;
    } else {
      const rules = buildMediumRules(world);
      if (rules.color_warmth) self.body.warmth = rules.color_warmth.intensity;
      if (rules.calm_region) self.body.coherence = rules.calm_region.intensity;
      if (rules.heterogeneity) self.body.vitality = rules.heterogeneity.intensity;
      if (rules.sharp_edge) self.body.tension = rules.sharp_edge.intensity;
    }
    self.body.x = 0.5;
    self.body.y = 0.52;
  }
  self.field.width = width;
  self.field.height = height;

  const steps = options.steps ?? 24;
  for (let i = 0; i < steps; i += 1) {
    step(self, 1 / 60);
  }

  return { mediumId, width, height, background, usedEngine, self };
}

/**
 * Build today's still: Medium surface (engine or committed PNG) + Ray on top.
 */
export function renderDailyFrame(options: DailyFrameOptions): DailyFrameResult {
  if (!options.outDir.trim()) {
    throw new RangeError("outDir must be non-empty");
  }

  const scene = prepareDailyScene(options);
  const { mediumId, width, height, background, usedEngine, self } = scene;

  const rgba = renderFrame(self, { width, height, background });
  const png = encodePng(width, height, rgba);

  const date = options.date ?? utcDateStamp();
  mkdirSync(options.outDir, { recursive: true });
  const datedPath = join(options.outDir, `${date}.png`);
  const latestPath = join(options.outDir, "latest.png");
  writeFileSync(datedPath, png);
  writeFileSync(latestPath, png);

  return {
    mediumId,
    width,
    height,
    datedPath,
    latestPath,
    bytes: png.length,
    usedEngine,
  };
}

export { utcDateStamp };

/** Re-export for CLI that only wants Ray PNG (tests / debug). */
export function renderRayOnlyPng(seed = "daily"): Uint8Array {
  const self = createSelfState({ seed });
  for (let i = 0; i < 12; i += 1) step(self, 1 / 60);
  return renderSnapshotPng(self, { width: 256, height: 256 });
}
