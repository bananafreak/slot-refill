import { describe, expect, it } from "vitest";
import {
  offerLinkConfigFromEnv,
  readOfferLink,
  signOfferLink,
} from "./offer-link.ts";

const SECRET = "a-long-random-secret-for-tests-only-0123456789";
const REQUEST = "5f0c2a8e-1b7d-4c3e-9a61-2d4f8b7e6c10";
const SENT = new Date("2026-12-14T08:00:00Z");
const offer = {
  requestId: REQUEST,
  appointmentStart: "2027-01-08T09:30:00.000Z",
  sentAt: SENT,
};

describe("offer link", () => {
  it("carries the request and the appointment start, valid for 24 hours", () => {
    const token = signOfferLink(offer, SECRET);
    expect(
      readOfferLink(token, SECRET, new Date("2026-12-15T07:59:59Z")),
    ).toEqual({
      requestId: REQUEST,
      appointmentStart: "2027-01-08T09:30:00.000Z",
      sentAt: SENT,
      expiresAt: new Date("2026-12-15T08:00:00Z"),
      expired: false,
    });
    expect(
      readOfferLink(token, SECRET, new Date("2026-12-15T08:00:00Z"))?.expired,
    ).toBe(true);
  });

  it("carries a request without an appointment", () => {
    const token = signOfferLink({ ...offer, appointmentStart: null }, SECRET);
    expect(readOfferLink(token, SECRET, SENT)?.appointmentStart).toBeNull();
  });

  it("is URL-safe and short enough for a text message", () => {
    const token = signOfferLink(offer, SECRET);
    expect(token).toMatch(/^[A-Za-z0-9._-]+$/);
    expect(token.length).toBeLessThanOrEqual(80);
  });

  it("refuses a changed link, another secret and anything that is not a link", () => {
    const token = signOfferLink(offer, SECRET);
    const other = "6f0c2a8e-1b7d-4c3e-9a61-2d4f8b7e6c10";
    expect(
      readOfferLink(token.replace(REQUEST, other), SECRET, SENT),
    ).toBeNull();
    expect(readOfferLink(token, `${SECRET}x`, SENT)).toBeNull();
    expect(readOfferLink("nonsense", SECRET, SENT)).toBeNull();
    expect(readOfferLink(`${token}.x`, SECRET, SENT)).toBeNull();
  });
});

describe("offerLinkConfigFromEnv", () => {
  it("reads the secret and the app's address, falling back to Vercel's production domain", () => {
    expect(
      offerLinkConfigFromEnv({
        LINK_SIGNING_SECRET: SECRET,
        APP_URL: "https://slot-refill.vercel.app/",
        VERCEL_PROJECT_PRODUCTION_URL: "other.vercel.app",
      }),
    ).toEqual({ secret: SECRET, baseUrl: "https://slot-refill.vercel.app" });
    expect(
      offerLinkConfigFromEnv({
        LINK_SIGNING_SECRET: SECRET,
        VERCEL_PROJECT_PRODUCTION_URL: "slot-refill.vercel.app",
      }).baseUrl,
    ).toBe("https://slot-refill.vercel.app");
  });

  it("refuses a short secret or no address, so no unusable link goes out", () => {
    expect(() =>
      offerLinkConfigFromEnv({
        LINK_SIGNING_SECRET: "short",
        APP_URL: "https://x.test",
      }),
    ).toThrow(/LINK_SIGNING_SECRET/);
    expect(() =>
      offerLinkConfigFromEnv({ LINK_SIGNING_SECRET: SECRET }),
    ).toThrow(/APP_URL/);
  });
});
