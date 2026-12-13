import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

// The clinic's way into the overview: a secret link carries CLINIC_ACCESS_TOKEN once, the server
// answers with an HTTP-only cookie and a redirect to a clean URL. The cookie holds a value derived
// from the token, never the token, so a new token shuts out every old cookie.

export const ACCESS_COOKIE = "clinic_access";
export const ACCESS_COOKIE_MAX_AGE = 30 * 24 * 60 * 60;

const COOKIE_LABEL = "slot-refill clinic access v1";

export function accessTokenFromEnv(
  env: Record<string, string | undefined> = process.env,
): string | undefined {
  const token = env.CLINIC_ACCESS_TOKEN?.trim();
  return token ? token : undefined;
}

/** Compares in constant time; hashing first evens out the lengths. */
function sameSecret(given: string, expected: string): boolean {
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export function tokenMatches(
  given: string,
  expected: string | undefined,
): boolean {
  if (!expected || !given) return false;
  return sameSecret(given, expected);
}

export function accessCookieValue(token: string): string {
  return createHmac("sha256", token).update(COOKIE_LABEL).digest("hex");
}

export function cookieGrantsAccess(
  cookie: string | undefined,
  expected: string | undefined,
): boolean {
  if (!expected || !cookie) return false;
  return sameSecret(cookie, accessCookieValue(expected));
}
