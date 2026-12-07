import Busboy from "busboy";
import { INTAKE_MAX_BYTES, slugifyTitle, validateTitle } from "../lib/intake.js";
import { normalizeWorldImage, validateUploadMeta } from "../lib/doorman.js";
import { fingerprintSeen } from "../lib/fingerprints.js";
import { persistIntakeStub } from "../lib/intake-store.js";
import { dryRunNavigationPreview } from "../lib/preview.js";
import { hasValidSession } from "../lib/session.js";

function parseMultipart(req) {
  return new Promise((resolve, reject) => {
    const bb = Busboy({
      headers: req.headers,
      limits: { files: 1, fields: 8, fileSize: INTAKE_MAX_BYTES },
    });
    const fields = {};
    let file = null;
    let truncated = false;

    bb.on("file", (name, stream, info) => {
      const chunks = [];
      stream.on("data", (chunk) => chunks.push(chunk));
      stream.on("limit", () => {
        truncated = true;
      });
      stream.on("end", () => {
        file = {
          field: name,
          filename: info.filename,
          mimeType: info.mimeType,
          buffer: Buffer.concat(chunks),
        };
      });
    });
    bb.on("field", (name, value) => {
      fields[name] = value;
    });
    bb.on("error", reject);
    bb.on("finish", () => resolve({ fields, file, truncated }));
    req.pipe(bb);
  });
}

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(body));
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.statusCode = 405;
    res.setHeader("Allow", "POST");
    res.end("Method Not Allowed");
    return;
  }

  if (!(await hasValidSession(req.headers.cookie))) {
    json(res, 401, { ok: false, error: "unauthorized" });
    return;
  }

  let parsed;
  try {
    parsed = await parseMultipart(req);
  } catch {
    json(res, 400, { ok: false, error: "bad_multipart" });
    return;
  }

  if (parsed.truncated) {
    json(res, 413, { ok: false, error: "image_too_large" });
    return;
  }

  const titleCheck = validateTitle(parsed.fields.title);
  if (!titleCheck.ok) {
    json(res, 400, { ok: false, error: titleCheck.code });
    return;
  }

  const image = parsed.file;
  const metaCheck = validateUploadMeta(
    image
      ? {
          name: image.filename,
          type: image.mimeType,
          size: image.buffer.length,
          buffer: image.buffer,
        }
      : null,
  );
  if (!metaCheck.ok) {
    json(res, metaCheck.code === "image_too_large" ? 413 : 400, {
      ok: false,
      error: metaCheck.code,
    });
    return;
  }

  let normalized;
  try {
    normalized = await normalizeWorldImage({
      buffer: image.buffer,
      mimeType: image.mimeType,
      filename: image.filename,
    });
  } catch (err) {
    const code = err?.code || "image_corrupt";
    json(res, 400, { ok: false, error: code });
    return;
  }

  if (await fingerprintSeen(normalized.fingerprint)) {
    json(res, 409, { ok: false, error: "image_duplicate" });
    return;
  }

  let preview;
  try {
    preview = await dryRunNavigationPreview(normalized.surface.buffer);
  } catch (err) {
    console.error("preview failed", err);
    json(res, 500, { ok: false, error: "preview_failed" });
    return;
  }

  const slug = slugifyTitle(titleCheck.title);
  try {
    const stub = await persistIntakeStub({
      title: titleCheck.title,
      slug,
      fingerprint: normalized.fingerprint,
      surface: normalized.surface,
      original: normalized.original,
      preview,
    });
    json(res, 200, {
      ok: true,
      message: "پیش‌نمایش آماده",
      stub: {
        id: stub.id,
        title: stub.title,
        slug: stub.slug,
        status: stub.status,
        fingerprint: stub.fingerprint,
        surface: stub.surface,
        stored: stub.stored?.backend,
        createdAt: stub.createdAt,
      },
      preview: {
        kind: preview.kind,
        signals: preview.signals,
        rules: preview.rules,
        note: preview.note,
        thumbnailDataUrl: preview.thumbnailDataUrl,
      },
    });
  } catch (err) {
    console.error("intake persist failed", err);
    json(res, 500, { ok: false, error: "persist_failed" });
  }
}
