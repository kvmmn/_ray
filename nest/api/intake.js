import Busboy from "busboy";
import {
  slugifyTitle,
  validateImageMeta,
  validateTitle,
} from "../lib/intake.js";
import { persistIntakeStub } from "../lib/intake-store.js";
import { hasValidSession } from "../lib/session.js";

function parseMultipart(req) {
  return new Promise((resolve, reject) => {
    const bb = Busboy({
      headers: req.headers,
      limits: { files: 1, fields: 8, fileSize: 4 * 1024 * 1024 },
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
  const imageCheck = validateImageMeta(
    image
      ? {
          name: image.filename,
          type: image.mimeType,
          size: image.buffer.length,
        }
      : null,
  );
  if (!imageCheck.ok) {
    json(res, 400, { ok: false, error: imageCheck.code });
    return;
  }

  const slug = slugifyTitle(titleCheck.title);
  try {
    const stub = await persistIntakeStub({
      title: titleCheck.title,
      slug,
      filename: image.filename || "image.bin",
      contentType: image.mimeType,
      buffer: image.buffer,
    });
    json(res, 200, {
      ok: true,
      message: "رسید",
      stub: {
        id: stub.id,
        title: stub.title,
        slug: stub.slug,
        status: stub.status,
        stored: stub.stored?.backend,
        createdAt: stub.createdAt,
      },
    });
  } catch (err) {
    console.error("intake persist failed", err);
    json(res, 500, { ok: false, error: "persist_failed" });
  }
}
