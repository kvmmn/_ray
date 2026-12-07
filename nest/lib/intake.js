/**
 * World intake helpers (P8-3).
 * Full doorman (HEIC, GPS, 1024px, dedupe) is P8-4.
 */

export const INTAKE_MAX_BYTES = 4 * 1024 * 1024; // Hobby function body budget
export const INTAKE_PREFIX = "intake";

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
 * @param {{ name?: string, type?: string, size?: number } | null | undefined} file
 */
export function validateImageMeta(file) {
  if (!file || typeof file !== "object") {
    return { ok: false, code: "image_required" };
  }
  const type = String(file.type || "");
  if (!type.startsWith("image/")) {
    return { ok: false, code: "image_required" };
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

export function buildIntakeStub({ title, slug, filename, contentType, byteLength, stored }) {
  const now = new Date().toISOString();
  return {
    kind: "world-intake-stub",
    version: 1,
    id: `${slug}-${Date.now().toString(36)}`,
    title,
    slug,
    filename: filename || "upload.bin",
    contentType: contentType || "application/octet-stream",
    byteLength: byteLength ?? 0,
    status: "queued-stub",
    stored: stored || { backend: "none" },
    createdAt: now,
  };
}
