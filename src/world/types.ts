/** How a Medium enters the Nest: a 2D image or a compiled generative model. */
export type MediumKind = "model" | "image";

/** Lifecycle state of a Medium in the MediumQueue. */
export type MediumStatus = "draft" | "queued" | "visited";

/** Rules configuration stored in medium.json. */
export interface MediumRulesConfig {
  auto: boolean;
  overrides: Record<string, unknown>;
}

/** Metadata for a world (Medium) stored in worlds/<id>/medium.json. */
export interface MediumMeta {
  id: string;
  title: string;
  artist: string;
  kind: MediumKind;
  addedAt: string;
  status: MediumStatus;
  rules: MediumRulesConfig;
  source?: string;
  original?: string;
  notes?: string;
}

/** Decoded RGBA pixel surface from worlds/<id>/surface.png. */
export interface WorldSurface {
  width: number;
  height: number;
  channels: 4;
  /** Row-major RGBA pixel buffer (length === width * height * 4). */
  data: Uint8Array;
  path: string;
  byteLength: number;
}

/** Raw result of decoding a PNG byte buffer into RGBA pixels. */
export interface DecodedPng {
  width: number;
  height: number;
  channels: 4;
  bitDepth: number;
  colorType: number;
  data: Uint8Array;
}

/** Normalized [0..1] experiential forces governing a model Medium. */
export interface WorldForces {
  vitality: number;
  warmth: number;
  tension: number;
  erosion: number;
  coherence: number;
}

/** Spatial and aesthetic boundary contract for a world edge. */
export interface SeamContract {
  elevation: number;
  dominantArchetype: string;
  paletteAnchor: string;
  atmosphereTone: string;
  continuityTags: string[];
  notes: string;
}

/** Conceptual framing fields inside manifest.json. */
export interface ManifestConcept {
  essence?: string;
  polarity?: string;
  lightMythos?: string;
  spatialNarrative?: string;
  [key: string]: unknown;
}

export type Vec3 = [number, number, number];

export interface ManifestCamera {
  position: Vec3;
  target: Vec3;
  up: Vec3;
  fovYDeg: number;
  zNear: number;
  zFar: number;
}

export interface ManifestLighting {
  keyDir: Vec3;
  keyColor: string;
  keyIntensity: number;
  fillDir: Vec3;
  fillColor: string;
  fillIntensity: number;
  skyColor: string;
  groundColor: string;
  ambientIntensity: number;
  rimColor: string;
  rimIntensity: number;
  fogColor: string;
  fogStart: number;
  fogDensity: number;
  bgTop: string;
  bgBottom: string;
  exposure: number;
  contrast: number;
  saturation: number;
  aoStrength: number;
  shadowStrength: number;
  [key: string]: unknown;
}

export interface ManifestPaletteStop {
  t: number;
  color: string;
}

export interface ManifestPalette {
  subsurface: number;
  roughness: number;
  subsurfaceColor: string;
  stops: ManifestPaletteStop[];
}

export interface ManifestEntity {
  id: string;
  name: string;
  role: string;
  archetype: string;
  essence: string;
  layer: string;
  narrativeWeight: number;
  params: Record<string, unknown>;
}

/** Conceptual blueprint for a model Medium stored in worlds/<id>/manifest.json. */
export interface WorldManifest {
  id: string;
  title: string;
  version: string;
  seed: number;
  width: number;
  height: number;
  concept: ManifestConcept;
  forces: WorldForces;
  seams: Record<string, SeamContract>;
  camera: ManifestCamera;
  lighting: ManifestLighting;
  palettes: Record<string, ManifestPalette>;
  entities: ManifestEntity[];
}

/** Fully loaded and validated world (Medium). */
export interface LoadedWorld {
  id: string;
  dir: string;
  medium: MediumMeta;
  surface: WorldSurface;
  manifest: WorldManifest | null;
}

export interface LoadWorldOptions {
  /** Base directory containing world folders (defaults to ./worlds). */
  worldsDir?: string;
}
