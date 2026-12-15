import { describe, expect, it } from "vitest";
import type { MedevioClient, MedevioConfig } from "../medevio/client.ts";
import { resetTestClinic } from "./reset-clinic.ts";

const TEST_API: MedevioConfig = {
  baseUrl: "https://api.medevio.dev",
  clinicSlug: "test-clinic",
  apiKey: "test-key",
};

/** A Medevio that records each call and stops the reset at the first one. */
function stoppingMedevio(calls: string[]): MedevioClient {
  const stop = async (path: string): Promise<never> => {
    calls.push(`medevio ${path}`);
    throw new Error("stopped");
  };
  return {
    get: stop,
    post: stop,
    put: stop,
    patch: stop,
    delete: stop,
    me: () => stop("/me"),
    clinic: () => stop("/clinic"),
  };
}

describe("resetTestClinic", () => {
  it("clears the clinic's saved choice of types before it reads the seed's setup (ADR-008)", async () => {
    const calls: string[] = [];
    await expect(
      resetTestClinic(stoppingMedevio(calls), TEST_API, async (slug) => {
        calls.push(`clear ${slug}`);
      }),
    ).rejects.toThrow("stopped");
    expect(calls[0]).toBe("clear test-clinic");
    expect(calls.length).toBeGreaterThan(1);
  });

  it("clears nothing outside the test API", async () => {
    const calls: string[] = [];
    await expect(
      resetTestClinic(
        stoppingMedevio(calls),
        { ...TEST_API, baseUrl: "https://api.medevio.cz" },
        async (slug) => {
          calls.push(`clear ${slug}`);
        },
      ),
    ).rejects.toThrow(/test API/);
    expect(calls).toEqual([]);
  });
});
