import { next } from "@vercel/edge";
import { SESSION_COOKIE, sessionTokenFromPassword } from "./lib/gate.js";

export const config = {
  matcher: ["/home", "/home.html"],
};

export default async function middleware(request) {
  const expected = await sessionTokenFromPassword(process.env.NEST_PASSWORD);
  const cookie = request.cookies.get(SESSION_COOKIE)?.value;
  if (expected && cookie === expected) {
    return next();
  }
  const url = new URL("/", request.url);
  url.searchParams.set("next", "/home");
  return Response.redirect(url, 302);
}
