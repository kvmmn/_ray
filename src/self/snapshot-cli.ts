import {
  DEFAULT_SNAPSHOT_HEIGHT,
  DEFAULT_SNAPSHOT_WIDTH,
  renderSnapshotPng,
} from "./snapshot";
import { createSelfState, step } from "./step";

export type SnapshotCliOptions = {
  outPath: string;
  width: number;
  height: number;
  steps: number;
  dt: number;
  seed: number | string;
  help: boolean;
};

export type SnapshotCliResult = {
  outPath: string;
  width: number;
  height: number;
  steps: number;
  seed: number | string;
  png: Uint8Array;
};

export const SNAPSHOT_USAGE = [
  "Usage: npm run snapshot -- [options]",
  "",
  "Options:",
  "  -o, --out <path>     Output PNG path (default: snapshot.png)",
  "  --width <px>         Image width in pixels (default: 512)",
  "  --height <px>        Image height in pixels (default: 512)",
  "  --steps <n>          Simulation steps before rendering (default: 30)",
  "  --dt <seconds>       Delta time per step in seconds (default: 1/60)",
  "  --seed <value>       Deterministic PRNG seed (default: ray)",
  "  -h, --help           Show this help message",
].join("\n");

function parsePositiveInt(flag: string, raw: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) {
    throw new Error(`${flag} must be a positive integer (got "${raw}")`);
  }
  return n;
}

function parseNonNegativeInt(flag: string, raw: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) {
    throw new Error(`${flag} must be a non-negative integer (got "${raw}")`);
  }
  return n;
}

function parsePositiveNumber(flag: string, raw: string): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) {
    throw new Error(`${flag} must be a positive number (got "${raw}")`);
  }
  return n;
}

function parseSeed(raw: string): number | string {
  if (/^\d+$/.test(raw)) {
    const asNumber = Number(raw);
    if (Number.isSafeInteger(asNumber)) return asNumber;
  }
  return raw;
}

export function parseSnapshotArgs(argv: readonly string[]): SnapshotCliOptions {
  const options: SnapshotCliOptions = {
    outPath: "snapshot.png",
    width: DEFAULT_SNAPSHOT_WIDTH,
    height: DEFAULT_SNAPSHOT_HEIGHT,
    steps: 30,
    dt: 1 / 60,
    seed: "ray",
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === "-h" || token === "--help") {
      options.help = true;
      continue;
    }

    const eqIdx = token.indexOf("=");
    const flag = eqIdx >= 0 ? token.slice(0, eqIdx) : token;
    const readValue = (): string => {
      if (eqIdx >= 0) return token.slice(eqIdx + 1);
      if (i + 1 >= argv.length) {
        throw new Error(`Missing value for ${flag}`);
      }
      return argv[++i];
    };

    switch (flag) {
      case "-o":
      case "--out":
        options.outPath = readValue();
        break;
      case "--width":
        options.width = parsePositiveInt(flag, readValue());
        break;
      case "--height":
        options.height = parsePositiveInt(flag, readValue());
        break;
      case "--steps":
        options.steps = parseNonNegativeInt(flag, readValue());
        break;
      case "--dt":
        options.dt = parsePositiveNumber(flag, readValue());
        break;
      case "--seed":
        options.seed = parseSeed(readValue());
        break;
      default:
        throw new Error(`Unknown option: ${token}`);
    }
  }

  return options;
}

export function generateSnapshot(
  options: Omit<SnapshotCliOptions, "help">,
): SnapshotCliResult {
  const state = createSelfState({
    width: options.width,
    height: options.height,
    seed: options.seed,
  });

  for (let i = 0; i < options.steps; i++) {
    step(state, options.dt);
  }

  const png = renderSnapshotPng(state, {
    width: options.width,
    height: options.height,
  });

  return {
    outPath: options.outPath,
    width: options.width,
    height: options.height,
    steps: options.steps,
    seed: options.seed,
    png,
  };
}
