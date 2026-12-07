import { next } from "@vercel/functions";
import { SESSION_COOKIE, sessionTokenFromPassword } from "./lib/gate.js";
import { cookieValue } from "./lib/session.js";

export const config = {
  matcher: ["/home", "/home.html", "/new", "/new.html"],
};

export default async function middleware(request) {
  const expected = await sessionTokenFromPassword(process.env.NEST_PASSWORD);
  const cookie = cookieValue(request.headers.get("cookie"), SESSION_COOKIE);
  if (expected && cookie === expected) {
    return next();
  }
  const url = new URL("/", request.url);
  const nextPath = request.nextUrl?.pathname || new URL(request.url).pathname;
  url.searchParams.set("next", nextPath.startsWith("/new") ? "/new" : "/home");
  return Response.redirect(url, 302);
}
