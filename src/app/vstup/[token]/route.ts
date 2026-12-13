import { type NextRequest, NextResponse } from "next/server";
import {
  ACCESS_COOKIE,
  ACCESS_COOKIE_MAX_AGE,
  accessCookieValue,
  accessTokenFromEnv,
  tokenMatches,
} from "@/lib/access";

// The clinic's secret link. A matching token leaves the access cookie; any token ends on the clean
// overview URL, so the address bar, history and referrers never keep it and a wrong one learns nothing.
export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/vstup/[token]">,
) {
  const { token } = await ctx.params;
  const expected = accessTokenFromEnv();
  const response = NextResponse.redirect(new URL("/", request.url), 303);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  if (expected && tokenMatches(token, expected)) {
    response.cookies.set(ACCESS_COOKIE, accessCookieValue(expected), {
      httpOnly: true,
      secure: request.nextUrl.protocol === "https:",
      sameSite: "lax",
      path: "/",
      maxAge: ACCESS_COOKIE_MAX_AGE,
    });
  }
  return response;
}
