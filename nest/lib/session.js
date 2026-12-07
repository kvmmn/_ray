import { SESSION_COOKIE, sessionTokenFromPassword } from "./gate.js";

export function cookieValue(cookieHeader, name) {
  const raw = cookieHeader || "";
  for (const part of raw.split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    if (trimmed.slice(0, eq) !== name) continue;
    return decodeURIComponent(trimmed.slice(eq + 1));
  }
  return undefined;
}

/** True when request Cookie header carries a valid nest session. */
export async function hasValidSession(cookieHeader) {
  const expected = await sessionTokenFromPassword(process.env.NEST_PASSWORD);
  if (!expected) return false;
  const cookie = cookieValue(cookieHeader, SESSION_COOKIE);
  return Boolean(cookie && cookie === expected);
}

export { SESSION_COOKIE };
