/**
 * Nest password gate helpers (P8-2).
 * Password lives only in Vercel Env `NEST_PASSWORD` — never in git.
 */

export const SESSION_COOKIE = "ray_nest_session";
export const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 7; // 7 days

/** Stable session token derived from the nest password (no separate session store). */
export async function sessionTokenFromPassword(password) {
  const key = String(password ?? "");
  if (!key) return null;
  const data = new TextEncoder().encode(`ray-nest-session-v1:${key}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function parseJsonBody(raw) {
  if (raw == null || raw === "") return {};
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(String(raw));
  } catch {
    return {};
  }
}

export function checkPassword(submitted, expected) {
  if (!expected || typeof expected !== "string") {
    return { ok: false, code: "gate_not_configured" };
  }
  if (typeof submitted !== "string" || submitted.length === 0) {
    return { ok: false, code: "bad_password" };
  }
  if (submitted !== expected) {
    return { ok: false, code: "bad_password" };
  }
  return { ok: true };
}
