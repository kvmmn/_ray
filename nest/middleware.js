import { next } from "@vercel/functions";
import { SESSION_COOKIE, sessionTokenFromPassword } from "./lib/gate.js";

export const config = {
  matcher: ["/home", "/home.html"],
};

function cookieValue(request, name) {
  const raw = request.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    if (trimmed.slice(0, eq) !== name) continue;
    return decodeURIComponent(trimmed.slice(eq + 1));
  }
  return undefined;
}

export default async function middleware(request) {
  const expected = await sessionTokenFromPassword(process.env.NEST_PASSWORD);
  const cookie = cookieValue(request, SESSION_COOKIE);
  if (expected && cookie === expected) {
    return next();
  }
  const url = new URL("/", request.url);
  url.searchParams.set("next", "/home");
  return Response.redirect(url, 302);
}
