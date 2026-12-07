import sharp from "sharp";

/**
 * Dry-run navigation preview for an image Medium (P8-5).
 * Mirrors docs/notes/medium-rules.md image path (signals → suggested perturbations).
 */

const RULE_NAMES = {
  sharp_edge: "tectonic_edge",
  color_warmth: "ember_warmth",
  calm_region: "coherent_pool",
  contrast: "strata_contrast",
  texture: "eroded_grain",
  heterogeneity: "vital_mosaic",
};

function clamp01(value) {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function roundIntensity(value) {
  return Math.round(clamp01(value) * 1000) / 1000;
}

function mean(field) {
  let sum = 0;
  for (let i = 0; i < field.length; i += 1) sum += field[i];
  return field.length === 0 ? 0 : sum / field.length;
}

function sobelEdgeMean(luma, width, height) {
  let sum = 0;
  let count = 0;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      const gx =
        -luma[i - width - 1] +
        luma[i - width + 1] -
        2 * luma[i - 1] +
        2 * luma[i + 1] -
        luma[i + width - 1] +
        luma[i + width + 1];
      const gy =
        -luma[i - width - 1] -
        2 * luma[i - width] -
        luma[i - width + 1] +
        luma[i + width - 1] +
        2 * luma[i + width] +
        luma[i + width + 1];
      sum += Math.hypot(gx, gy);
      count += 1;
    }
  }
  return count === 0 ? 0 : clamp01(sum / count / 2);
}

function rulesFromSignals(signals) {
  return {
    sharp_edge: {
      name: RULE_NAMES.sharp_edge,
      intensity: signals.sharp_edge,
    },
    color_warmth: {
      name: RULE_NAMES.color_warmth,
      intensity: signals.color_warmth,
    },
    calm_region: {
      name: RULE_NAMES.calm_region,
      intensity: signals.calm_region,
    },
    contrast: {
      name: RULE_NAMES.contrast,
      intensity: signals.contrast,
    },
    texture: {
      name: RULE_NAMES.texture,
      intensity: signals.texture,
    },
    heterogeneity: {
      name: RULE_NAMES.heterogeneity,
      intensity: signals.heterogeneity,
    },
  };
}

/** Build dry-run preview + optional thumbnail data URL from a surface PNG buffer. */
export async function dryRunNavigationPreview(surfaceBuffer, options = {}) {
  const gridSize = options.gridSize ?? 64;
  const { data, info } = await sharp(surfaceBuffer)
    .resize(gridSize, gridSize, { fit: "fill" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const width = info.width;
  const height = info.height;
  const n = width * height;
  const luma = new Float32Array(n);
  const warm = new Float32Array(n);
  let contrastAcc = 0;

  for (let i = 0; i < n; i += 1) {
    const r = data[i * 4] / 255;
    const g = data[i * 4 + 1] / 255;
    const b = data[i * 4 + 2] / 255;
    luma[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    warm[i] = clamp01((r - b + 1) / 2);
    contrastAcc += Math.abs(r - g) + Math.abs(g - b) + Math.abs(r - b);
  }

  const edge = sobelEdgeMean(luma, width, height);
  const warmth = mean(warm);
  const contrast = clamp01(contrastAcc / (n * 3));
  const calm = clamp01(1 - edge);
  const texture = edge;
  const heterogeneity = clamp01(0.55 * contrast + 0.45 * edge);

  const signals = {
    sharp_edge: roundIntensity(edge),
    color_warmth: roundIntensity(warmth),
    calm_region: roundIntensity(calm),
    contrast: roundIntensity(contrast),
    texture: roundIntensity(texture),
    heterogeneity: roundIntensity(heterogeneity),
  };

  const thumb = await sharp(surfaceBuffer)
    .resize({ width: 160, height: 160, fit: "inside" })
    .png()
    .toBuffer();

  return {
    kind: "image-dry-run",
    version: 1,
    grid: { width, height },
    signals,
    rules: rulesFromSignals(signals),
    thumbnailDataUrl: `data:image/png;base64,${thumb.toString("base64")}`,
    note: "دور خشک روی سطح تصویر؛ تأیید یعنی ورود به صف دنیاها.",
  };
}
