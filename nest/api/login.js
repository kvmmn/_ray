import {
  SESSION_COOKIE,
  SESSION_MAX_AGE_SEC,
  checkPassword,
  parseJsonBody,
  sessionTokenFromPassword,
} from "../lib/gate.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.statusCode = 405;
    res.setHeader("Allow", "POST");
    res.end("Method Not Allowed");
    return;
  }

  const body = parseJsonBody(req.body);
  const expected = process.env.NEST_PASSWORD;
  const result = checkPassword(body.password, expected);
  if (!result.ok) {
    res.statusCode = result.code === "gate_not_configured" ? 503 : 401;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ ok: false, error: result.code }));
    return;
  }

  const token = await sessionTokenFromPassword(expected);
  const secure = process.env.VERCEL ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE_SEC}${secure}`,
  );
  res.statusCode = 200;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify({ ok: true }));
}
