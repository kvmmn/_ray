import { hasValidSession } from "../lib/session.js";
import { buildNestStatus } from "../lib/status.js";

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "private, max-age=30");
  res.end(JSON.stringify(body));
}

/**
 * Ops status for Nest home panel (P10-3).
 * Session required. Never returns secret values — only presence flags + life summary.
 */
export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.statusCode = 405;
    res.setHeader("Allow", "GET");
    res.end("Method Not Allowed");
    return;
  }

  if (!(await hasValidSession(req.headers.cookie))) {
    json(res, 401, { ok: false, error: "unauthorized" });
    return;
  }

  try {
    const status = await buildNestStatus(process.env);
    json(res, 200, status);
  } catch (err) {
    console.error("status failed", err);
    json(res, 500, {
      ok: false,
      error: "status_failed",
      detail: String(err?.message || err).slice(0, 300),
    });
  }
}
