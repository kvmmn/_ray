/**
 * World intake helpers (P8-3 / P8-4).
 */

/** Soft cap for this Hobby function body (Vercel ~4.5MB). */
export const INTAKE_MAX_BYTES = Math.floor(4.5 * 1024 * 1024);

/** Architecture target from docs/architecture/06-world-intake.md (when platform allows). */
export const INTAKE_ARCH_MAX_BYTES = 20 * 1024 * 1024;

export const INTAKE_PREFIX = "intake";

export const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
  "image/heic-sequence",
]);

/** Title → world id slug (Latin + digits + hyphens; Persian titles get a short hash suffix). */
export function slugifyTitle(title) {
  const raw = String(title ?? "").trim();
  const ascii = raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);

  if (ascii.length >= 2) return ascii;

  let hash = 0;
  for (let i = 0; i < raw.length; i += 1) {
    hash = (hash * 31 + raw.charCodeAt(i)) >>> 0;
  }
  return `world-${hash.toString(16).padStart(8, "0")}`;
}

export function validateTitle(title) {
  if (typeof title !== "string") {
    return { ok: false, code: "title_required" };
  }
  const trimmed = title.trim();
  if (!trimmed) {
    return { ok: false, code: "title_required" };
  }
  if (trimmed.length > 120) {
    return { ok: false, code: "title_too_long" };
  }
  return { ok: true, title: trimmed };
}

/**
 * @deprecated Prefer doorman.validateUploadMeta — kept for light callers/tests.
 * @param {{ name?: string, type?: string, size?: number } | null | undefined} file
 */
export function validateImageMeta(file) {
  if (!file || typeof file !== "object") {
    return { ok: false, code: "image_required" };
  }
  const type = String(file.type || "").toLowerCase();
  if (!ALLOWED_IMAGE_TYPES.has(type) && !type.startsWith("image/")) {
    return { ok: false, code: "image_type" };
  }
  if (!ALLOWED_IMAGE_TYPES.has(type) && type.startsWith("image/")) {
    return { ok: false, code: "image_type" };
  }
  const size = Number(file.size ?? 0);
  if (!Number.isFinite(size) || size <= 0) {
    return { ok: false, code: "image_required" };
  }
  if (size > INTAKE_MAX_BYTES) {
    return { ok: false, code: "image_too_large" };
  }
  return { ok: true };
}

export function buildIntakeStub({
  title,
  slug,
  filename,
  contentType,
  byteLength,
  stored,
  fingerprint,
  surface,
  original,
}) {
  const now = new Date().toISOString();
  return {
    kind: "world-intake-stub",
    version: 2,
    id: `${slug}-${Date.now().toString(36)}`,
    title,
    slug,
    filename: filename || "upload.bin",
    contentType: contentType || "application/octet-stream",
    byteLength: byteLength ?? 0,
    fingerprint: fingerprint || null,
    surface: surface || null,
    original: original
      ? {
          filename: original.filename,
          contentType: original.contentType,
          byteLength: original.byteLength,
        }
      : null,
    status: "awaiting-confirm",
    preview: null,
    stored: stored || { backend: "none" },
    createdAt: now,
  };
}
