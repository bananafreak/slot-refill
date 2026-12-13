import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

// The patient's offer link (spec: Patient links): signed with a server secret, it carries the
// request, the start of the appointment the offer was made for and an expiry 24 hours after
// sending. It is the only thing the patient page trusts; no database holds it.

const VALID_MS = 24 * 60 * 60_000;
const LABEL = "slot-refill offer link v1";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BASE36 = /^[0-9a-z]+$/;
const NONE = "-";

export type OfferLink = {
  requestId: string;
  /** The appointment the offer would bring forward; null for a request without one. */
  appointmentStart: string | null;
  /** When the offer went out: a decline or queue message after it answers this offer. */
  sentAt: Date;
  expiresAt: Date;
  /** An expired link still says whose it is: its page offers to join the queue (ticket 06). */
  expired: boolean;
};

export type OfferLinkConfig = { secret: string; baseUrl: string };

/** LINK_SIGNING_SECRET (32 characters at least), and APP_URL or Vercel's production domain. */
export function offerLinkConfigFromEnv(
  env: Record<string, string | undefined> = process.env,
): OfferLinkConfig {
  const secret = env.LINK_SIGNING_SECRET?.trim() ?? "";
  if (secret.length < 32) {
    throw new Error(
      "Set LINK_SIGNING_SECRET to a random string of 32 characters or more",
    );
  }
  const domain = env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  const baseUrl = env.APP_URL?.trim() || (domain ? `https://${domain}` : "");
  if (!baseUrl) {
    throw new Error(
      "Set APP_URL to the app's address, e.g. https://slot-refill.vercel.app",
    );
  }
  return { secret, baseUrl: baseUrl.replace(/\/+$/, "") };
}

/** The address of the patient page for this link (ticket 06). */
export const offerUrl = (config: OfferLinkConfig, token: string) =>
  `${config.baseUrl}/nabidka/${token}`;

const seconds = (instant: Date) => Math.floor(instant.getTime() / 1000);

/** 128 bits of HMAC-SHA256 keep the link short for a text message. */
function signature(payload: string, secret: string): Buffer {
  return createHmac("sha256", secret)
    .update(`${LABEL}|${payload}`)
    .digest()
    .subarray(0, 16);
}

export function signOfferLink(
  offer: { requestId: string; appointmentStart: string | null; sentAt: Date },
  secret: string,
): string {
  const appointment = offer.appointmentStart
    ? seconds(new Date(offer.appointmentStart)).toString(36)
    : NONE;
  const expires = seconds(new Date(offer.sentAt.getTime() + VALID_MS)).toString(
    36,
  );
  const payload = `${offer.requestId}.${appointment}.${expires}`;
  return `${payload}.${signature(payload, secret).toString("base64url")}`;
}

/** The link's content, or null for anything this server did not sign. */
export function readOfferLink(
  token: string,
  secret: string,
  now: Date,
): OfferLink | null {
  const parts = token.split(".");
  if (parts.length !== 4) return null;
  const [requestId, appointment, expires, signed] = parts as [
    string,
    string,
    string,
    string,
  ];
  if (!UUID.test(requestId) || !BASE36.test(expires)) return null;
  if (appointment !== NONE && !BASE36.test(appointment)) return null;
  const given = Buffer.from(signed, "base64url");
  const expected = signature(`${requestId}.${appointment}.${expires}`, secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return null;
  }
  const expiresAt = new Date(Number.parseInt(expires, 36) * 1000);
  return {
    requestId,
    appointmentStart:
      appointment === NONE
        ? null
        : new Date(Number.parseInt(appointment, 36) * 1000).toISOString(),
    sentAt: new Date(expiresAt.getTime() - VALID_MS),
    expiresAt,
    expired: now.getTime() >= expiresAt.getTime(),
  };
}
