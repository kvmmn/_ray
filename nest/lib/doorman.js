import { createHash } from "node:crypto";
import sharp from "sharp";
import heicConvert from "heic-convert";
import {
  INTAKE_ARCH_MAX_BYTES,
  INTAKE_MAX_BYTES,
  ALLOWED_IMAGE_TYPES,
} from "./intake.js";

export const SURFACE_LONG_EDGE = 1024;

const HEIC_TYPES = new Set(["image/heic", "image/heif", "image/heic-sequence"]);

export function fingerprintBuffer(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

export function sniffImageKind(buffer, mimeType, filename = "") {
  const type = String(mimeType || "").toLowerCase();
  const name = String(filename || "").toLowerCase();
  if (buffer?.length >= 12) {
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      return { kind: "jpeg", mime: "image/jpeg" };
    }
    if (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    ) {
      return { kind: "png", mime: "image/png" };
    }
    if (
      buffer[0] === 0x47 &&
      buffer[1] === 0x49 &&
      buffer[2] === 0x46 &&
      buffer[3] === 0x38
    ) {
      return { kind: "gif", mime: "image/gif" };
    }
    if (
      buffer.toString("ascii", 0, 4) === "RIFF" &&
      buffer.toString("ascii", 8, 12) === "WEBP"
    ) {
      return { kind: "webp", mime: "image/webp" };
    }
    const ftyp = buffer.toString("ascii", 4, 8);
    if (ftyp === "ftyp") {
      const brand = buffer.toString("ascii", 8, 12);
      if (/heic|heix|heif|mif1|msf1/i.test(brand)) {
        return { kind: "heic", mime: "image/heic" };
      }
    }
  }
  if (HEIC_TYPES.has(type) || /\.heic$|\.heif$/i.test(name)) {
    return { kind: "heic", mime: type || "image/heic" };
  }
  if (ALLOWED_IMAGE_TYPES.has(type)) {
    return { kind: type.split("/")[1], mime: type };
  }
  return null;
}

/**
 * Light meta check before decoding (type allow-list + size).
 * Architecture allows 20MB; Hobby request body is capped at INTAKE_MAX_BYTES.
 */
export function validateUploadMeta(file) {
  if (!file || typeof file !== "object") {
    return { ok: false, code: "image_required" };
  }
  const size = Number(file.size ?? file.buffer?.length ?? 0);
  if (!Number.isFinite(size) || size <= 0) {
    return { ok: false, code: "image_required" };
  }
  if (size > INTAKE_MAX_BYTES) {
    return { ok: false, code: "image_too_large" };
  }
  if (size > INTAKE_ARCH_MAX_BYTES) {
    return { ok: false, code: "image_too_large" };
  }
  const sniffed = sniffImageKind(file.buffer, file.type || file.mimeType, file.name || file.filename);
  if (!sniffed) {
    return { ok: false, code: "image_type" };
  }
  return { ok: true, sniffed, size };
}

async function toRasterBuffer(buffer, sniffed) {
  if (sniffed.kind === "heic") {
    try {
      const out = await heicConvert({
        buffer,
        format: "PNG",
        quality: 1,
      });
      return Buffer.from(out);
    } catch {
      const err = new Error("heic_convert_failed");
      err.code = "image_corrupt";
      throw err;
    }
  }
  return buffer;
}

/**
 * Normalize upload: HEIC→PNG, auto-orient, sRGB, long edge ≤1024, strip metadata.
 * Returns surface PNG + original bytes (architecture: keep original).
 */
export async function normalizeWorldImage({
  buffer,
  mimeType,
  filename,
}) {
  const meta = validateUploadMeta({
    buffer,
    type: mimeType,
    name: filename,
    size: buffer.length,
  });
  if (!meta.ok) {
    const err = new Error(meta.code);
    err.code = meta.code;
    throw err;
  }

  const fingerprint = fingerprintBuffer(buffer);
  let raster;
  try {
    raster = await toRasterBuffer(buffer, meta.sniffed);
  } catch (e) {
    if (e.code) throw e;
    const err = new Error("image_corrupt");
    err.code = "image_corrupt";
    throw err;
  }

  let pipeline;
  try {
    pipeline = sharp(raster, { failOn: "error" }).rotate();
    const info = await pipeline.metadata();
    if (!info.width || !info.height) {
      const err = new Error("image_corrupt");
      err.code = "image_corrupt";
      throw err;
    }
    const surface = await pipeline
      .resize({
        width: SURFACE_LONG_EDGE,
        height: SURFACE_LONG_EDGE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .toColorspace("srgb")
      .png({ compressionLevel: 8 })
      .toBuffer({ resolveWithObject: true });

    return {
      fingerprint,
      original: {
        buffer,
        contentType: meta.sniffed.mime,
        filename: filename || `upload.${meta.sniffed.kind || "bin"}`,
        byteLength: buffer.length,
      },
      surface: {
        buffer: surface.data,
        contentType: "image/png",
        filename: "surface.png",
        byteLength: surface.data.length,
        width: surface.info.width,
        height: surface.info.height,
      },
      source: {
        mime: meta.sniffed.mime,
        kind: meta.sniffed.kind,
        width: info.width,
        height: info.height,
      },
    };
  } catch (e) {
    if (e.code && String(e.code).startsWith("image_")) throw e;
    const err = new Error("image_corrupt");
    err.code = "image_corrupt";
    throw err;
  }
}
