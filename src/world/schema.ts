import type {
  ManifestCamera,
  ManifestConcept,
  ManifestEntity,
  ManifestLighting,
  ManifestPalette,
  ManifestPaletteStop,
  MediumKind,
  MediumMeta,
  MediumRulesConfig,
  MediumStatus,
  SeamContract,
  Vec3,
  WorldForces,
  WorldManifest,
} from "./types";

const MEDIUM_KINDS: ReadonlySet<string> = new Set<MediumKind>(["model", "image"]);
const MEDIUM_STATUSES: ReadonlySet<string> = new Set<MediumStatus>(["draft", "queued", "visited"]);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const WORLD_ID_RE = /^[a-z0-9][a-z0-9._-]*$/;

export class WorldValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WorldValidationError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new WorldValidationError(`${label} must be a JSON object`);
  }
  return value;
}

function assertNonEmptyString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new WorldValidationError(`${label} must be a non-empty string`);
  }
  return value;
}

function assertString(value: unknown, label: string): string {
  if (typeof value !== "string") {
    throw new WorldValidationError(`${label} must be a string`);
  }
  return value;
}

function assertFiniteNumber(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new WorldValidationError(`${label} must be a finite number`);
  }
  return value;
}

function assertUnitInterval(value: unknown, label: string): number {
  const num = assertFiniteNumber(value, label);
  if (num < 0 || num > 1) {
    throw new WorldValidationError(`${label} must be within [0, 1], got ${num}`);
  }
  return num;
}

function assertPositiveInt(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw new WorldValidationError(`${label} must be a positive integer`);
  }
  return value;
}

function assertInt(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new WorldValidationError(`${label} must be an integer`);
  }
  return value;
}

function assertVec3(value: unknown, label: string): Vec3 {
  if (!Array.isArray(value) || value.length !== 3) {
    throw new WorldValidationError(`${label} must be a 3-element numeric tuple`);
  }
  return [
    assertFiniteNumber(value[0], `${label}[0]`),
    assertFiniteNumber(value[1], `${label}[1]`),
    assertFiniteNumber(value[2], `${label}[2]`),
  ];
}

function assertHexColor(value: unknown, label: string): string {
  const str = assertString(value, label);
  if (!HEX_COLOR_RE.test(str)) {
    throw new WorldValidationError(`${label} must be a 6-digit hex color (#rrggbb), got "${str}"`);
  }
  return str;
}

/** Validate a parsed medium.json object against the Medium schema. */
export function validateMedium(raw: unknown): MediumMeta {
  const obj = assertRecord(raw, "medium.json");

  const id = assertNonEmptyString(obj.id, "medium.id");
  if (!WORLD_ID_RE.test(id)) {
    throw new WorldValidationError(
      `medium.id must match ${WORLD_ID_RE.source}, got "${id}"`,
    );
  }

  const title = assertNonEmptyString(obj.title, "medium.title");
  const artist = assertNonEmptyString(obj.artist, "medium.artist");

  const kindRaw = assertNonEmptyString(obj.kind, "medium.kind");
  if (!MEDIUM_KINDS.has(kindRaw)) {
    throw new WorldValidationError(
      `medium.kind must be "model" or "image", got "${kindRaw}"`,
    );
  }
  const kind = kindRaw as MediumKind;

  const addedAt = assertNonEmptyString(obj.addedAt, "medium.addedAt");

  const statusRaw = assertNonEmptyString(obj.status, "medium.status");
  if (!MEDIUM_STATUSES.has(statusRaw)) {
    throw new WorldValidationError(
      `medium.status must be "draft", "queued", or "visited", got "${statusRaw}"`,
    );
  }
  const status = statusRaw as MediumStatus;

  const rulesObj = assertRecord(obj.rules, "medium.rules");
  if (typeof rulesObj.auto !== "boolean") {
    throw new WorldValidationError("medium.rules.auto must be a boolean");
  }
  const overrides = assertRecord(rulesObj.overrides, "medium.rules.overrides");
  const rules: MediumRulesConfig = {
    auto: rulesObj.auto,
    overrides: { ...overrides },
  };

  const result: MediumMeta = {
    id,
    title,
    artist,
    kind,
    addedAt,
    status,
    rules,
  };

  if (obj.source !== undefined) {
    result.source = assertNonEmptyString(obj.source, "medium.source");
  }
  if (obj.original !== undefined) {
    result.original = assertNonEmptyString(obj.original, "medium.original");
  }
  if (obj.notes !== undefined) {
    result.notes = assertString(obj.notes, "medium.notes");
  }

  return result;
}

function validateForces(raw: unknown): WorldForces {
  const obj = assertRecord(raw, "manifest.forces");
  return {
    vitality: assertUnitInterval(obj.vitality, "manifest.forces.vitality"),
    warmth: assertUnitInterval(obj.warmth, "manifest.forces.warmth"),
    tension: assertUnitInterval(obj.tension, "manifest.forces.tension"),
    erosion: assertUnitInterval(obj.erosion, "manifest.forces.erosion"),
    coherence: assertUnitInterval(obj.coherence, "manifest.forces.coherence"),
  };
}

function validateSeam(edge: string, raw: unknown): SeamContract {
  const label = `manifest.seams.${edge}`;
  const obj = assertRecord(raw, label);

  if (!Array.isArray(obj.continuityTags)) {
    throw new WorldValidationError(`${label}.continuityTags must be a string array`);
  }
  const continuityTags = obj.continuityTags.map((tag, idx) =>
    assertNonEmptyString(tag, `${label}.continuityTags[${idx}]`),
  );

  return {
    elevation: assertUnitInterval(obj.elevation, `${label}.elevation`),
    dominantArchetype: assertNonEmptyString(obj.dominantArchetype, `${label}.dominantArchetype`),
    paletteAnchor: assertNonEmptyString(obj.paletteAnchor, `${label}.paletteAnchor`),
    atmosphereTone: assertHexColor(obj.atmosphereTone, `${label}.atmosphereTone`),
    continuityTags,
    notes: assertString(obj.notes, `${label}.notes`),
  };
}

function validateCamera(raw: unknown): ManifestCamera {
  const obj = assertRecord(raw, "manifest.camera");
  const fovYDeg = assertFiniteNumber(obj.fovYDeg, "manifest.camera.fovYDeg");
  if (fovYDeg <= 0 || fovYDeg >= 180) {
    throw new WorldValidationError(`manifest.camera.fovYDeg must be in (0, 180), got ${fovYDeg}`);
  }
  const zNear = assertFiniteNumber(obj.zNear, "manifest.camera.zNear");
  const zFar = assertFiniteNumber(obj.zFar, "manifest.camera.zFar");
  if (zNear <= 0) {
    throw new WorldValidationError(`manifest.camera.zNear must be > 0, got ${zNear}`);
  }
  if (zFar <= zNear) {
    throw new WorldValidationError(
      `manifest.camera.zFar (${zFar}) must be greater than zNear (${zNear})`,
    );
  }

  return {
    position: assertVec3(obj.position, "manifest.camera.position"),
    target: assertVec3(obj.target, "manifest.camera.target"),
    up: assertVec3(obj.up, "manifest.camera.up"),
    fovYDeg,
    zNear,
    zFar,
  };
}

function validateLighting(raw: unknown): ManifestLighting {
  const obj = assertRecord(raw, "manifest.lighting");
  return {
    ...obj,
    keyDir: assertVec3(obj.keyDir, "manifest.lighting.keyDir"),
    keyColor: assertHexColor(obj.keyColor, "manifest.lighting.keyColor"),
    keyIntensity: assertFiniteNumber(obj.keyIntensity, "manifest.lighting.keyIntensity"),
    fillDir: assertVec3(obj.fillDir, "manifest.lighting.fillDir"),
    fillColor: assertHexColor(obj.fillColor, "manifest.lighting.fillColor"),
    fillIntensity: assertFiniteNumber(obj.fillIntensity, "manifest.lighting.fillIntensity"),
    skyColor: assertHexColor(obj.skyColor, "manifest.lighting.skyColor"),
    groundColor: assertHexColor(obj.groundColor, "manifest.lighting.groundColor"),
    ambientIntensity: assertFiniteNumber(obj.ambientIntensity, "manifest.lighting.ambientIntensity"),
    rimColor: assertHexColor(obj.rimColor, "manifest.lighting.rimColor"),
    rimIntensity: assertFiniteNumber(obj.rimIntensity, "manifest.lighting.rimIntensity"),
    fogColor: assertHexColor(obj.fogColor, "manifest.lighting.fogColor"),
    fogStart: assertFiniteNumber(obj.fogStart, "manifest.lighting.fogStart"),
    fogDensity: assertFiniteNumber(obj.fogDensity, "manifest.lighting.fogDensity"),
    bgTop: assertHexColor(obj.bgTop, "manifest.lighting.bgTop"),
    bgBottom: assertHexColor(obj.bgBottom, "manifest.lighting.bgBottom"),
    exposure: assertFiniteNumber(obj.exposure, "manifest.lighting.exposure"),
    contrast: assertFiniteNumber(obj.contrast, "manifest.lighting.contrast"),
    saturation: assertFiniteNumber(obj.saturation, "manifest.lighting.saturation"),
    aoStrength: assertFiniteNumber(obj.aoStrength, "manifest.lighting.aoStrength"),
    shadowStrength: assertFiniteNumber(obj.shadowStrength, "manifest.lighting.shadowStrength"),
  };
}

function validatePalette(name: string, raw: unknown): ManifestPalette {
  const label = `manifest.palettes.${name}`;
  const obj = assertRecord(raw, label);

  if (!Array.isArray(obj.stops) || obj.stops.length === 0) {
    throw new WorldValidationError(`${label}.stops must be a non-empty array`);
  }

  const stops: ManifestPaletteStop[] = obj.stops.map((entry, idx) => {
    const stopObj = assertRecord(entry, `${label}.stops[${idx}]`);
    return {
      t: assertUnitInterval(stopObj.t, `${label}.stops[${idx}].t`),
      color: assertHexColor(stopObj.color, `${label}.stops[${idx}].color`),
    };
  });

  return {
    subsurface: assertUnitInterval(obj.subsurface, `${label}.subsurface`),
    roughness: assertUnitInterval(obj.roughness, `${label}.roughness`),
    subsurfaceColor: assertHexColor(obj.subsurfaceColor, `${label}.subsurfaceColor`),
    stops,
  };
}

function validateEntity(index: number, raw: unknown): ManifestEntity {
  const label = `manifest.entities[${index}]`;
  const obj = assertRecord(raw, label);
  const params = assertRecord(obj.params, `${label}.params`);

  return {
    id: assertNonEmptyString(obj.id, `${label}.id`),
    name: assertNonEmptyString(obj.name, `${label}.name`),
    role: assertNonEmptyString(obj.role, `${label}.role`),
    archetype: assertNonEmptyString(obj.archetype, `${label}.archetype`),
    essence: assertString(obj.essence, `${label}.essence`),
    layer: assertNonEmptyString(obj.layer, `${label}.layer`),
    narrativeWeight: assertUnitInterval(obj.narrativeWeight, `${label}.narrativeWeight`),
    params: { ...params },
  };
}

/** Validate a parsed manifest.json object against the WorldManifest schema. */
export function validateManifest(raw: unknown): WorldManifest {
  const obj = assertRecord(raw, "manifest.json");

  const id = assertNonEmptyString(obj.id, "manifest.id");
  if (!WORLD_ID_RE.test(id)) {
    throw new WorldValidationError(
      `manifest.id must match ${WORLD_ID_RE.source}, got "${id}"`,
    );
  }

  const title = assertNonEmptyString(obj.title, "manifest.title");
  const version = assertNonEmptyString(obj.version, "manifest.version");
  const seed = assertInt(obj.seed, "manifest.seed");
  const width = assertPositiveInt(obj.width, "manifest.width");
  const height = assertPositiveInt(obj.height, "manifest.height");

  const conceptObj = assertRecord(obj.concept, "manifest.concept");
  const concept: ManifestConcept = { ...conceptObj };

  const forces = validateForces(obj.forces);

  const seamsObj = assertRecord(obj.seams, "manifest.seams");
  const seams: Record<string, SeamContract> = {};
  for (const [edge, seamRaw] of Object.entries(seamsObj)) {
    seams[edge] = validateSeam(edge, seamRaw);
  }

  const camera = validateCamera(obj.camera);
  const lighting = validateLighting(obj.lighting);

  const palettesObj = assertRecord(obj.palettes, "manifest.palettes");
  const palettes: Record<string, ManifestPalette> = {};
  for (const [name, paletteRaw] of Object.entries(palettesObj)) {
    palettes[name] = validatePalette(name, paletteRaw);
  }

  if (!Array.isArray(obj.entities)) {
    throw new WorldValidationError("manifest.entities must be an array");
  }
  const entities = obj.entities.map((entry, idx) => validateEntity(idx, entry));

  return {
    id,
    title,
    version,
    seed,
    width,
    height,
    concept,
    forces,
    seams,
    camera,
    lighting,
    palettes,
    entities,
  };
}
