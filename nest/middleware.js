import { next } from "@vercel/functions";
import { SESSION_COOKIE, sessionTokenFromPassword } from "./lib/gate.js";
import { cookieValue } from "./lib/session.js";

export const config = {
  matcher: [
    "/home",
    "/home.html",
    "/new",
    "/new.html",
    "/journal",
    "/journal.html",
    "/video",
    "/video.html",
  ],
};

export default async function middleware(request) {
  const expected = await sessionTokenFromPassword(process.env.NEST_PASSWORD);
  const cookie = cookieValue(request.headers.get("cookie"), SESSION_COOKIE);
  if (expected && cookie === expected) {
    return next();
  }
  const url = new URL("/", request.url);
  const pathname =
    request.nextUrl?.pathname || new URL(request.url).pathname;
  let nextPath = "/home";
  if (pathname.startsWith("/new")) nextPath = "/new";
  else if (pathname.startsWith("/journal")) nextPath = "/journal";
  else if (pathname.startsWith("/video")) nextPath = "/video";
  url.searchParams.set("next", nextPath);
  return Response.redirect(url, 302);
}
