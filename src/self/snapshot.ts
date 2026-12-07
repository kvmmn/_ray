import { encodePng } from "./png";
import type { SelfState } from "./step";

export const DEFAULT_SNAPSHOT_WIDTH = 512;
export const DEFAULT_SNAPSHOT_HEIGHT = 512;

export type SnapshotOptions = {
  width?: number;
  height?: number;
  /**
   * Optional RGBA backdrop (length width*height*4). When set, Ray is drawn
   * on top instead of the default dark field (used for daily world frames).
   */
  background?: Uint8Array;
};

type RgbaColor = readonly [number, number, number, number];

type ColorStop = {
  at: number;
  color: RgbaColor;
};

const TWO_PI = Math.PI * 2;
const BACKDROP_R = 7 / 255;
const BACKDROP_G = 9 / 255;
const BACKDROP_B = 12 / 255;

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function resolveDimension(
  explicit: number | undefined,
  fieldDim: number,
  fallback: number,
): number {
  if (explicit !== undefined) {
    if (!Number.isInteger(explicit) || explicit <= 0) {
      throw new RangeError(`Invalid snapshot dimension: ${explicit}`);
    }
    return explicit;
  }
  if (Number.isFinite(fieldDim) && fieldDim >= 2) {
    return Math.round(fieldDim);
  }
  return fallback;
}

/**
 * Converts HSL (h in degrees, s and l in 0..100) + alpha (0..1) into
 * normalized sRGB RGBA components in [0, 1].
 */
function hsla(h: number, sPercent: number, lPercent: number, a: number): RgbaColor {
  const hue = (((h % 360) + 360) % 360) / 360;
  const s = clamp(sPercent / 100, 0, 1);
  const l = clamp(lPercent / 100, 0, 1);
  const alpha = clamp(a, 0, 1);

  if (s === 0) {
    return [l, l, l, alpha];
  }

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;

  const hueToChannel = (t: number): number => {
    let wrapped = t;
    if (wrapped < 0) wrapped += 1;
    if (wrapped > 1) wrapped -= 1;
    if (wrapped < 1 / 6) return p + (q - p) * 6 * wrapped;
    if (wrapped < 1 / 2) return q;
    if (wrapped < 2 / 3) return p + (q - p) * (2 / 3 - wrapped) * 6;
    return p;
  };

  return [
    hueToChannel(hue + 1 / 3),
    hueToChannel(hue),
    hueToChannel(hue - 1 / 3),
    alpha,
  ];
}

function sampleGradient(t: number, stops: readonly ColorStop[]): RgbaColor {
  const u = clamp(t, 0, 1);
  if (u <= stops[0].at) return stops[0].color;
  const last = stops[stops.length - 1];
  if (u >= last.at) return last.color;

  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (u >= a.at && u <= b.at) {
      const span = b.at - a.at;
      const f = span > 0 ? (u - a.at) / span : 0;
      return [
        a.color[0] + (b.color[0] - a.color[0]) * f,
        a.color[1] + (b.color[1] - a.color[1]) * f,
        a.color[2] + (b.color[2] - a.color[2]) * f,
        a.color[3] + (b.color[3] - a.color[3]) * f,
      ];
    }
  }
  return last.color;
}

/**
 * Evaluates a periodic Catmull-Rom spline over radial samples and returns both
 * the radius r(theta) and its angular derivative dr/dtheta.
 */
function sampleContour(
  theta: number,
  radii: readonly number[],
): { r: number; drDtheta: number } {
  const n = radii.length;
  if (n === 0) return { r: 1, drDtheta: 0 };
  if (n === 1) return { r: radii[0], drDtheta: 0 };

  const wrapped = ((theta % TWO_PI) + TWO_PI) % TWO_PI;
  const u = (wrapped / TWO_PI) * n;
  const i1 = Math.floor(u) % n;
  const t = u - Math.floor(u);
  const t2 = t * t;
  const t3 = t2 * t;

  const p0 = radii[(i1 - 1 + n) % n];
  const p1 = radii[i1];
  const p2 = radii[(i1 + 1) % n];
  const p3 = radii[(i1 + 2) % n];

  const a = 2 * p1;
  const b = -p0 + p2;
  const c = 2 * p0 - 5 * p1 + 4 * p2 - p3;
  const d = -p0 + 3 * p1 - 3 * p2 + p3;

  const r = 0.5 * (a + b * t + c * t2 + d * t3);
  const drDt = 0.5 * (b + 2 * c * t + 3 * d * t2);
  const drDtheta = drDt * (n / TWO_PI);
  return { r, drDtheta };
}

function distanceToSegmentSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 1e-12) {
    const dx = px - ax;
    const dy = py - ay;
    return dx * dx + dy * dy;
  }
  const t = clamp(((px - ax) * vx + (py - ay) * vy) / lenSq, 0, 1);
  const projX = ax + vx * t;
  const projY = ay + vy * t;
  const dx = px - projX;
  const dy = py - projY;
  return dx * dx + dy * dy;
}

/**
 * Pure, deterministic headless software renderer for a single Ray frame.
 * Returns an 8-bit RGBA Uint8Array of length width * height * 4 without
 * mutating state or requiring DOM/canvas APIs.
 */
export function renderFrame(
  state: SelfState,
  options?: SnapshotOptions,
): Uint8Array {
  const width = resolveDimension(
    options?.width,
    state.field.width,
    DEFAULT_SNAPSHOT_WIDTH,
  );
  const height = resolveDimension(
    options?.height,
    state.field.height,
    DEFAULT_SNAPSHOT_HEIGHT,
  );

  const { body, field, membrane } = state;
  const cx = body.x * width;
  const cy = body.y * height;
  const minDim = Math.min(width, height);
  const maxDim = Math.max(width, height);
  const radius = Math.max(1, minDim * 0.16 * body.scale);

  const rot = field.time * 0.05 * body.curiosity;
  const cosNegRot = Math.cos(-rot);
  const sinNegRot = Math.sin(-rot);
  const cosRot = Math.cos(rot);
  const sinRot = Math.sin(rot);

  // Ambient field glow gradient (mirrors express.ts clearField)
  const ambientMaxR = Math.max(1, maxDim * 0.62);
  const ambientStops: ColorStop[] = [
    { at: 0, color: hsla(body.hue, 35, 18, 0.55) },
    { at: 0.45, color: hsla(body.hue + 20, 22, 10, 0.28) },
    { at: 1, color: [BACKDROP_R, BACKDROP_G, BACKDROP_B, 0] },
  ];

  // Soft outer aura (mirrors express.ts drawRay aura)
  const auraInnerR = radius * 0.2;
  const auraOuterR = radius * 2.4;
  const auraSpan = Math.max(1e-4, auraOuterR - auraInnerR);
  const auraStops: ColorStop[] = [
    { at: 0, color: hsla(body.hue + 24, 60, 55, 0.22 + body.vitality * 0.2) },
    { at: 1, color: hsla(body.hue, 30, 20, 0) },
  ];

  // Organic 12-harmonic contour from body.form
  const form = body.form.length > 0 ? body.form : [0.55];
  const contourRadii = new Array<number>(form.length);
  let maxContourR = 0;
  for (let i = 0; i < form.length; i++) {
    const wobble =
      Math.sin(field.time * (1.2 + body.warmth) + i) * 0.06 * body.vitality +
      Math.cos(field.time * 0.7 + i * 1.7) * 0.04 * body.tension;
    const r = Math.max(0.5, radius * (form[i] + wobble));
    contourRadii[i] = r;
    if (r > maxContourR) maxContourR = r;
  }

  const fillInnerR = radius * 0.08;
  const fillOuterR = radius * 1.2;
  const fillSpan = Math.max(1e-4, fillOuterR - fillInnerR);
  const fillStops: ColorStop[] = [
    {
      at: 0,
      color: hsla(
        body.hue + 18,
        70,
        58 + body.warmth * 16,
        0.85 + body.vitality * 0.1,
      ),
    },
    {
      at: 0.5,
      color: hsla(body.hue, 50, 38 + body.vitality * 12, 0.55),
    },
    {
      at: 1,
      color: hsla(body.hue - 20, 35, 16, 0.05),
    },
  ];

  const strokeColor = hsla(
    body.hue + 8,
    45,
    82,
    0.35 + body.coherence * 0.35,
  );
  const contourHalfStroke = 0.7;

  // Inner ember core
  const emberR = radius * (0.22 + body.warmth * 0.14);
  const emberColor = hsla(
    body.hue + 30,
    80,
    72,
    0.55 + body.vitality * 0.35,
  );

  // Echo tendency rings (mirrors tendencies/echo.ts)
  const hasEcho = membrane.list().some((t) => t.id === "echo");
  const echoR1 = radius * (1.4 + 0.2 * Math.sin(field.time * 1.5));
  const echoR2 = echoR1 * 1.18;
  const echoAlpha = 0.05 + body.curiosity * 0.08;
  const echoColor1 = hsla(body.hue + 40, 40, 70, echoAlpha);
  const echoColor2 = hsla(body.hue + 48, 35, 66, echoAlpha * 0.5);

  const rgb = new Float32Array(width * height * 3);
  const contourBound = maxContourR * 1.25 + 3;
  const background = options?.background;
  if (background !== undefined) {
    const expected = width * height * 4;
    if (background.length !== expected) {
      throw new RangeError(
        `background RGBA length mismatch: expected ${expected}, got ${background.length}`,
      );
    }
    for (let i = 0, p = 0; i < width * height; i += 1, p += 4) {
      const o = i * 3;
      // Premultiply-ish: treat alpha as coverage over default backdrop
      const a = background[p + 3]! / 255;
      const inv = 1 - a;
      rgb[o] = (background[p]! / 255) * a + BACKDROP_R * inv;
      rgb[o + 1] = (background[p + 1]! / 255) * a + BACKDROP_G * inv;
      rgb[o + 2] = (background[p + 2]! / 255) * a + BACKDROP_B * inv;
    }
  }

  // Main per-pixel pass: backdrop, ambient field, aura, organic contour, ember
  for (let y = 0; y < height; y++) {
    const py = y + 0.5;
    const dy = py - cy;
    const rowOffset = y * width * 3;

    for (let x = 0; x < width; x++) {
      const px = x + 0.5;
      const dx = px - cx;
      const dist = Math.hypot(dx, dy);

      let r: number;
      let g: number;
      let b: number;
      if (background !== undefined) {
        const o = rowOffset + x * 3;
        r = rgb[o]!;
        g = rgb[o + 1]!;
        b = rgb[o + 2]!;
      } else {
        r = BACKDROP_R;
        g = BACKDROP_G;
        b = BACKDROP_B;
      }

      // Ambient field radial gradient
      if (dist < ambientMaxR) {
        const amb = sampleGradient(dist / ambientMaxR, ambientStops);
        const a = amb[3];
        if (a > 0) {
          const inv = 1 - a;
          r = amb[0] * a + r * inv;
          g = amb[1] * a + g * inv;
          b = amb[2] * a + b * inv;
        }
      }

      // Soft aura
      if (dist < auraOuterR) {
        const auraT = (dist - auraInnerR) / auraSpan;
        const aura = sampleGradient(auraT, auraStops);
        const a = aura[3];
        if (a > 0) {
          const inv = 1 - a;
          r = aura[0] * a + r * inv;
          g = aura[1] * a + g * inv;
          b = aura[2] * a + b * inv;
        }
      }

      // Organic contour fill + stroke
      if (dist <= contourBound) {
        const lx = dx * cosNegRot - dy * sinNegRot;
        const ly = dx * sinNegRot + dy * cosNegRot;
        const theta = Math.atan2(ly, lx);
        const { r: contourR, drDtheta } = sampleContour(theta, contourRadii);
        const gradNorm = Math.hypot(1, drDtheta / Math.max(dist, 1e-3));
        const sdf = (dist - contourR) / gradNorm;

        const fillCov = clamp(0.5 - sdf, 0, 1);
        if (fillCov > 0) {
          const fillT = (dist - fillInnerR) / fillSpan;
          const fill = sampleGradient(fillT, fillStops);
          const a = fill[3] * fillCov;
          if (a > 0) {
            const inv = 1 - a;
            r = fill[0] * a + r * inv;
            g = fill[1] * a + g * inv;
            b = fill[2] * a + b * inv;
          }
        }

        const strokeCov = clamp(contourHalfStroke + 0.5 - Math.abs(sdf), 0, 1);
        if (strokeCov > 0) {
          const a = strokeColor[3] * strokeCov;
          const inv = 1 - a;
          r = strokeColor[0] * a + r * inv;
          g = strokeColor[1] * a + g * inv;
          b = strokeColor[2] * a + b * inv;
        }
      }

      // Inner ember
      if (dist <= emberR + 1.5) {
        const emberCov = clamp(0.5 - (dist - emberR), 0, 1);
        if (emberCov > 0) {
          const a = emberColor[3] * emberCov;
          const inv = 1 - a;
          r = emberColor[0] * a + r * inv;
          g = emberColor[1] * a + g * inv;
          b = emberColor[2] * a + b * inv;
        }
      }

      // Echo rings (if echo tendency is attached)
      if (hasEcho) {
        const ring1Cov = clamp(0.625 + 0.5 - Math.abs(dist - echoR1), 0, 1);
        if (ring1Cov > 0) {
          const a = echoColor1[3] * ring1Cov;
          const inv = 1 - a;
          r = echoColor1[0] * a + r * inv;
          g = echoColor1[1] * a + g * inv;
          b = echoColor1[2] * a + b * inv;
        }
        const ring2Cov = clamp(0.5 + 0.5 - Math.abs(dist - echoR2), 0, 1);
        if (ring2Cov > 0) {
          const a = echoColor2[3] * ring2Cov;
          const inv = 1 - a;
          r = echoColor2[0] * a + r * inv;
          g = echoColor2[1] * a + g * inv;
          b = echoColor2[2] * a + b * inv;
        }
      }

      const idx = rowOffset + x * 3;
      rgb[idx] = r;
      rgb[idx + 1] = g;
      rgb[idx + 2] = b;
    }
  }

  // Sparse filaments — reaction residue (mirrors express.ts drawRay filaments)
  const filaments = 5 + Math.floor(body.curiosity * 6);
  const filamentColor = hsla(body.hue, 35, 85, 0.16 + body.tension * 0.2);
  const segments = 20;
  const filamentHalfWidth = 0.5;
  const filamentPad = 2;

  const toWorld = (lx: number, ly: number): readonly [number, number] => [
    cx + lx * cosRot - ly * sinRot,
    cy + lx * sinRot + ly * cosRot,
  ];

  const ptsX = new Float64Array(segments + 1);
  const ptsY = new Float64Array(segments + 1);

  for (let i = 0; i < filaments; i++) {
    const angle = (i / filaments) * TWO_PI + field.time * 0.2;
    const reach =
      radius * (1.25 + body.curiosity * 0.85 + 0.2 * Math.sin(field.time + i));

    const [p0x, p0y] = toWorld(
      Math.cos(angle) * radius * 0.3,
      Math.sin(angle) * radius * 0.3,
    );
    const [p1x, p1y] = toWorld(
      Math.cos(angle + 0.4) * radius * 0.9,
      Math.sin(angle + 0.4) * radius * 0.9,
    );
    const [p2x, p2y] = toWorld(
      Math.cos(angle) * reach,
      Math.sin(angle) * reach,
    );

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (let s = 0; s <= segments; s++) {
      const t = s / segments;
      const mt = 1 - t;
      const x = mt * mt * p0x + 2 * mt * t * p1x + t * t * p2x;
      const y = mt * mt * p0y + 2 * mt * t * p1y + t * t * p2y;
      ptsX[s] = x;
      ptsY[s] = y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }

    const xStart = Math.max(0, Math.floor(minX - filamentPad));
    const xEnd = Math.min(width - 1, Math.ceil(maxX + filamentPad));
    const yStart = Math.max(0, Math.floor(minY - filamentPad));
    const yEnd = Math.min(height - 1, Math.ceil(maxY + filamentPad));

    for (let y = yStart; y <= yEnd; y++) {
      const py = y + 0.5;
      const rowOffset = y * width * 3;
      for (let x = xStart; x <= xEnd; x++) {
        const px = x + 0.5;
        let minDistSq = Infinity;
        for (let s = 0; s < segments; s++) {
          const dSq = distanceToSegmentSq(
            px,
            py,
            ptsX[s],
            ptsY[s],
            ptsX[s + 1],
            ptsY[s + 1],
          );
          if (dSq < minDistSq) minDistSq = dSq;
        }
        const dist = Math.sqrt(minDistSq);
        const cov = clamp(filamentHalfWidth + 0.5 - dist, 0, 1);
        if (cov > 0) {
          const a = filamentColor[3] * cov;
          const inv = 1 - a;
          const idx = rowOffset + x * 3;
          rgb[idx] = filamentColor[0] * a + rgb[idx] * inv;
          rgb[idx + 1] = filamentColor[1] * a + rgb[idx + 1] * inv;
          rgb[idx + 2] = filamentColor[2] * a + rgb[idx + 2] * inv;
        }
      }
    }
  }

  // Quantize float RGB buffer to 8-bit RGBA
  const rgba = new Uint8Array(width * height * 4);
  const pixelCount = width * height;
  for (let i = 0; i < pixelCount; i++) {
    const src = i * 3;
    const dst = i * 4;
    rgba[dst] = Math.round(clamp(rgb[src], 0, 1) * 255);
    rgba[dst + 1] = Math.round(clamp(rgb[src + 1], 0, 1) * 255);
    rgba[dst + 2] = Math.round(clamp(rgb[src + 2], 0, 1) * 255);
    rgba[dst + 3] = 255;
  }

  return rgba;
}

/**
 * Renders a single Ray frame headlessly and encodes it as a deterministic
 * 8-bit RGBA PNG byte buffer.
 */
export function renderSnapshotPng(
  state: SelfState,
  options?: SnapshotOptions,
): Uint8Array {
  const width = resolveDimension(
    options?.width,
    state.field.width,
    DEFAULT_SNAPSHOT_WIDTH,
  );
  const height = resolveDimension(
    options?.height,
    state.field.height,
    DEFAULT_SNAPSHOT_HEIGHT,
  );
  const rgba = renderFrame(state, { width, height });
  return encodePng(width, height, rgba);
}
