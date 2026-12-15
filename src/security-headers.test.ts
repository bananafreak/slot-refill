import { describe, expect, it } from "vitest";
import nextConfig from "../next.config.ts";

// Hardening the security review asked for (ticket 15): no page framed by another site, no type
// sniffing, and private links kept out of search engines.

async function headersFor(path: string) {
  const rules = (await nextConfig.headers?.()) ?? [];
  const matches = (source: string) =>
    new RegExp(
      `^${source.replace(/:path\*/g, ".*").replace("(.*)", ".*")}$`,
    ).test(path);
  return Object.fromEntries(
    rules
      .filter((rule) => matches(rule.source))
      .flatMap((rule) => rule.headers.map((h) => [h.key, h.value])),
  );
}

describe("security headers", () => {
  it("lets only this site frame its pages and stops type sniffing everywhere", async () => {
    const headers = await headersFor("/demo");
    expect(headers["Content-Security-Policy"]).toBe("frame-ancestors 'self'");
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
  });

  it("keeps patient and clinic links out of search engines", async () => {
    expect((await headersFor("/nabidka/abc"))["X-Robots-Tag"]).toBe("noindex");
    expect((await headersFor("/vstup/abc"))["X-Robots-Tag"]).toBe("noindex");
    expect((await headersFor("/demo"))["X-Robots-Tag"]).toBeUndefined();
  });
});
