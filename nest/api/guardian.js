import {
  authorizeGuardianRequest,
  runGuardianCheck,
  yesterdayUtcDateString,
} from "../lib/guardian.js";

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(body));
}

/**
 * Vercel Cron (+ manual) missed-day guardian.
 * Auth: Authorization: Bearer $CRON_SECRET
 * Query: ?date=YYYY-MM-DD&dryRun=1
 */
export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "POST") {
    res.statusCode = 405;
    res.setHeader("Allow", "GET, POST");
    res.end("Method Not Allowed");
    return;
  }

  const auth = authorizeGuardianRequest(req, process.env);
  if (!auth.ok) {
    json(res, 401, { ok: false, error: auth.reason || "unauthorized" });
    return;
  }

  const url = new URL(req.url, "http://localhost");
  const dateParam = url.searchParams.get("date");
  const dryRun =
    url.searchParams.get("dryRun") === "1" ||
    url.searchParams.get("dry_run") === "1";

  try {
    const result = await runGuardianCheck({
      expectedDate: dateParam || yesterdayUtcDateString(),
      dryRun,
    });
    json(res, result.ok ? 200 : 503, result);
  } catch (err) {
    console.error("guardian failed", err);
    json(res, 500, {
      ok: false,
      error: "guardian_failed",
      detail: String(err?.message || err).slice(0, 300),
    });
  }
}
