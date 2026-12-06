import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import { decodePng } from "./png";
import { validateManifest, validateMedium, WorldValidationError } from "./schema";
import type { LoadedWorld, LoadWorldOptions, WorldManifest, WorldSurface } from "./types";

const DEFAULT_WORLDS_DIR = "worlds";
const MEDIUM_FILENAME = "medium.json";
const SURFACE_FILENAME = "surface.png";
const MANIFEST_FILENAME = "manifest.json";

function readJsonFile(filePath: string, label: string): unknown {
  let text: string;
  try {
    text = readFileSync(filePath, "utf-8");
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(`Failed to read ${label} at "${filePath}": ${detail}`);
  }

  try {
    return JSON.parse(text) as unknown;
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new WorldValidationError(`Invalid JSON in ${label} at "${filePath}": ${detail}`);
  }
}

function isDirectPath(worldIdOrPath: string): boolean {
  return (
    isAbsolute(worldIdOrPath) ||
    worldIdOrPath.includes("/") ||
    worldIdOrPath.includes("\\") ||
    worldIdOrPath.startsWith(".")
  );
}

/**
 * List available world IDs inside worldsDir (sorted lexicographically).
 * Only subdirectories containing a medium.json file are returned.
 */
export function listWorlds(worldsDir: string = DEFAULT_WORLDS_DIR): string[] {
  const root = resolve(worldsDir);
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    throw new Error(`Worlds directory not found: "${root}"`);
  }

  const entries = readdirSync(root, { withFileTypes: true });
  const ids: string[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const mediumPath = join(root, entry.name, MEDIUM_FILENAME);
    if (existsSync(mediumPath) && statSync(mediumPath).isFile()) {
      ids.push(entry.name);
    }
  }

  ids.sort();
  return ids;
}

/**
 * Load and validate a world (Medium) by ID (under worldsDir) or by direct directory path.
 * Reads medium.json, decodes surface.png into an RGBA buffer, and validates manifest.json
 * when present (required for kind === "model", optional for kind === "image").
 */
export function loadWorld(
  worldIdOrPath: string,
  options: LoadWorldOptions = {},
): LoadedWorld {
  if (typeof worldIdOrPath !== "string" || worldIdOrPath.trim().length === 0) {
    throw new WorldValidationError("World identifier or path must be a non-empty string");
  }

  const directPath = isDirectPath(worldIdOrPath);
  const worldsRoot = resolve(options.worldsDir ?? DEFAULT_WORLDS_DIR);
  const dir = directPath ? resolve(worldIdOrPath) : join(worldsRoot, worldIdOrPath);
  const expectedId = directPath ? undefined : worldIdOrPath;

  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    throw new Error(`World directory not found: "${dir}"`);
  }

  const mediumPath = join(dir, MEDIUM_FILENAME);
  if (!existsSync(mediumPath) || !statSync(mediumPath).isFile()) {
    throw new WorldValidationError(`Missing ${MEDIUM_FILENAME} in world directory "${dir}"`);
  }
  const medium = validateMedium(readJsonFile(mediumPath, MEDIUM_FILENAME));

  if (expectedId !== undefined && medium.id !== expectedId) {
    throw new WorldValidationError(
      `World id mismatch in "${mediumPath}": expected "${expectedId}", got "${medium.id}"`,
    );
  }

  const surfacePath = join(dir, SURFACE_FILENAME);
  if (!existsSync(surfacePath) || !statSync(surfacePath).isFile()) {
    throw new WorldValidationError(
      `Missing ${SURFACE_FILENAME} for world "${medium.id}" in "${dir}"`,
    );
  }
  const surfaceBytes = readFileSync(surfacePath);
  let decoded;
  try {
    decoded = decodePng(surfaceBytes);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new WorldValidationError(
      `Failed to decode ${SURFACE_FILENAME} for world "${medium.id}" at "${surfacePath}": ${detail}`,
    );
  }

  const surface: WorldSurface = {
    width: decoded.width,
    height: decoded.height,
    channels: decoded.channels,
    data: decoded.data,
    path: surfacePath,
    byteLength: surfaceBytes.byteLength,
  };

  const manifestPath = join(dir, MANIFEST_FILENAME);
  let manifest: WorldManifest | null = null;
  if (existsSync(manifestPath)) {
    if (!statSync(manifestPath).isFile()) {
      throw new WorldValidationError(
        `Expected ${MANIFEST_FILENAME} to be a file for world "${medium.id}" at "${manifestPath}"`,
      );
    }
    const parsedManifest = validateManifest(readJsonFile(manifestPath, MANIFEST_FILENAME));
    if (parsedManifest.id !== medium.id) {
      throw new WorldValidationError(
        `Manifest id mismatch in "${manifestPath}": medium.id is "${medium.id}", manifest.id is "${parsedManifest.id}"`,
      );
    }
    manifest = parsedManifest;
  } else if (medium.kind === "model") {
    throw new WorldValidationError(
      `Model world "${medium.id}" is missing required ${MANIFEST_FILENAME} in "${dir}"`,
    );
  }

  return {
    id: medium.id,
    dir,
    medium,
    surface,
    manifest,
  };
}
