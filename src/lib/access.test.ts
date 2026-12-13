import { describe, expect, it } from "vitest";
import {
  ACCESS_COOKIE_MAX_AGE,
  accessCookieValue,
  accessTokenFromEnv,
  cookieGrantsAccess,
  tokenMatches,
} from "./access.ts";

const TOKEN = "k3J9-secret-token_for-tests";

describe("accessTokenFromEnv", () => {
  it("reads the clinic's token", () => {
    expect(accessTokenFromEnv({ CLINIC_ACCESS_TOKEN: TOKEN })).toBe(TOKEN);
  });

  it("gives no token when it is unset or blank, so nobody gets in", () => {
    expect(accessTokenFromEnv({})).toBeUndefined();
    expect(accessTokenFromEnv({ CLINIC_ACCESS_TOKEN: "  " })).toBeUndefined();
  });
});

describe("tokenMatches", () => {
  it("accepts the clinic's token", () => {
    expect(tokenMatches(TOKEN, TOKEN)).toBe(true);
  });

  it("rejects another token, a prefix, an empty one or a missing configuration", () => {
    expect(tokenMatches("wrong", TOKEN)).toBe(false);
    expect(tokenMatches(TOKEN.slice(0, -1), TOKEN)).toBe(false);
    expect(tokenMatches("", TOKEN)).toBe(false);
    expect(tokenMatches(TOKEN, undefined)).toBe(false);
    expect(tokenMatches("", undefined)).toBe(false);
  });
});

describe("the access cookie", () => {
  it("does not carry the token itself", () => {
    const value = accessCookieValue(TOKEN);
    expect(value).not.toContain(TOKEN);
    expect(value).toMatch(/^[0-9a-f]{64}$/);
  });

  it("grants access while the token stays the same", () => {
    expect(cookieGrantsAccess(accessCookieValue(TOKEN), TOKEN)).toBe(true);
  });

  it("stops granting access once the token changes", () => {
    expect(cookieGrantsAccess(accessCookieValue(TOKEN), "new-token")).toBe(
      false,
    );
  });

  it("grants nothing without a cookie, with a forged one or without a configured token", () => {
    expect(cookieGrantsAccess(undefined, TOKEN)).toBe(false);
    expect(cookieGrantsAccess("", TOKEN)).toBe(false);
    expect(cookieGrantsAccess(TOKEN, TOKEN)).toBe(false);
    expect(cookieGrantsAccess(accessCookieValue(TOKEN), undefined)).toBe(false);
  });

  it("lasts 30 days", () => {
    expect(ACCESS_COOKIE_MAX_AGE).toBe(30 * 24 * 60 * 60);
  });
});
