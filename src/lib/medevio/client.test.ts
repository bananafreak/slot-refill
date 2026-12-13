import { describe, expect, it } from "vitest";
import {
  createMedevioClient,
  MedevioError,
  medevioConfigFromEnv,
} from "./client.ts";

const KEY = "test-key-3f9a";

describe("medevioConfigFromEnv", () => {
  it("reads base URL, clinic slug and key", () => {
    expect(
      medevioConfigFromEnv({
        MEDEVIO_API_BASE_URL: "https://api.medevio.dev/",
        MEDEVIO_CLINIC_SLUG: "test-clinic",
        MEDEVIO_API_KEY: KEY,
      }),
    ).toEqual({
      baseUrl: "https://api.medevio.dev",
      clinicSlug: "test-clinic",
      apiKey: KEY,
    });
  });

  it("names every missing variable without echoing the key", () => {
    const read = () =>
      medevioConfigFromEnv({ MEDEVIO_API_KEY: KEY, MEDEVIO_CLINIC_SLUG: "" });
    expect(read).toThrow(/MEDEVIO_API_BASE_URL.*MEDEVIO_CLINIC_SLUG/);
    expect(read).not.toThrow(new RegExp(KEY));
  });
});

type Call = { url: string; init: RequestInit };

function fakeFetch(status: number, body: unknown) {
  const calls: Call[] = [];
  const fetch = async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  };
  return { fetch, calls };
}

async function failure(call: Promise<unknown>): Promise<MedevioError> {
  try {
    await call;
  } catch (error) {
    return error as MedevioError;
  }
  throw new Error("expected the call to fail");
}

const config = {
  baseUrl: "https://api.medevio.dev",
  clinicSlug: "test-clinic",
  apiKey: KEY,
};

describe("Medevio client", () => {
  it("posts to a clinic path with the key as a bearer token and returns data", async () => {
    const { fetch, calls } = fakeFetch(200, { data: [{ id: "cal-1" }] });
    const medevio = createMedevioClient(config, fetch);

    const calendars = await medevio.post("/calendar/search", {
      pagination: { limit: 100 },
    });

    expect(calendars).toEqual([{ id: "cal-1" }]);
    expect(calls).toHaveLength(1);
    const [call] = calls;
    expect(call?.url).toBe(
      "https://api.medevio.dev/external/v1/clinics/test-clinic/calendar/search",
    );
    expect(call?.init.method).toBe("POST");
    expect(new Headers(call?.init.headers).get("Authorization")).toBe(
      `Bearer ${KEY}`,
    );
    expect(JSON.parse(String(call?.init.body))).toEqual({
      pagination: { limit: 100 },
    });
  });

  it("patches a clinic path with a JSON body", async () => {
    const { fetch, calls } = fakeFetch(200, { data: { id: "req-1" } });
    const medevio = createMedevioClient(config, fetch);

    const request = await medevio.patch("/patientRequests/req-1", {
      addTagIds: ["tag-1"],
    });

    expect(request).toEqual({ id: "req-1" });
    expect(calls[0]?.url).toBe(
      "https://api.medevio.dev/external/v1/clinics/test-clinic/patientRequests/req-1",
    );
    expect(calls[0]?.init.method).toBe("PATCH");
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      addTagIds: ["tag-1"],
    });
  });

  it("puts to a clinic path without a body", async () => {
    const { fetch, calls } = fakeFetch(200, { data: { status: "OK" } });
    const medevio = createMedevioClient(config, fetch);

    await medevio.put("/patientRequests/req-1/resolve");

    expect(calls[0]?.url).toBe(
      "https://api.medevio.dev/external/v1/clinics/test-clinic/patientRequests/req-1/resolve",
    );
    expect(calls[0]?.init.method).toBe("PUT");
    expect(calls[0]?.init.body).toBeUndefined();
  });

  it("deletes a clinic path without a body", async () => {
    const { fetch, calls } = fakeFetch(200, { data: { success: true } });
    const medevio = createMedevioClient(config, fetch);

    expect(await medevio.delete("/patientRecords")).toEqual({ success: true });
    expect(calls[0]?.url).toBe(
      "https://api.medevio.dev/external/v1/clinics/test-clinic/patientRecords",
    );
    expect(calls[0]?.init.method).toBe("DELETE");
    expect(calls[0]?.init.body).toBeUndefined();
  });

  it("reads the key's user outside the clinic path", async () => {
    const { fetch, calls } = fakeFetch(200, { data: { id: "user-1" } });
    const medevio = createMedevioClient(config, fetch);

    expect(await medevio.me()).toEqual({ id: "user-1" });
    expect(calls[0]?.url).toBe("https://api.medevio.dev/external/v1/user/me");
    expect(calls[0]?.init.method).toBe("GET");
  });

  it("reads the clinic itself at the clinic path", async () => {
    const { fetch, calls } = fakeFetch(200, {
      data: { id: "clinic-1", slug: "test-clinic", name: "Testovací klinika" },
    });
    const medevio = createMedevioClient(config, fetch);

    expect((await medevio.clinic()).name).toBe("Testovací klinika");
    expect(calls[0]?.url).toBe(
      "https://api.medevio.dev/external/v1/clinics/test-clinic",
    );
    expect(calls[0]?.init.method).toBe("GET");
  });

  it("turns the API's error shape into a MedevioError with status and code", async () => {
    const { fetch } = fakeFetch(400, {
      error: "Validation failed",
      code: "VALIDATION_FAILED",
      details: [{ path: "filter.since" }],
    });
    const medevio = createMedevioClient(config, fetch);

    const error = await failure(medevio.post("/calendar/search", {}));

    expect(error).toBeInstanceOf(MedevioError);
    expect(error).toMatchObject({
      status: 400,
      code: "VALIDATION_FAILED",
      details: [{ path: "filter.since" }],
    });
    expect(error.message).toContain("VALIDATION_FAILED");
    expect(error.message).toContain("/calendar/search");
  });

  it("keeps the key out of the error for a rejected key", async () => {
    const { fetch } = fakeFetch(401, {
      error: `Unknown token ${KEY}`,
      code: "UNAUTHENTICATED",
      details: { token: KEY, header: `Bearer ${KEY}` },
    });
    const medevio = createMedevioClient(config, fetch);

    const error = await failure(medevio.me());

    expect(error).toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
    expect(JSON.stringify(error)).not.toContain(KEY);
    expect(String(error.message)).not.toContain(KEY);
  });

  it("reports a non-JSON failure by its HTTP status", async () => {
    const medevio = createMedevioClient(
      config,
      async () => new Response("Bad gateway", { status: 502 }),
    );

    const error = await failure(medevio.get("/tags"));

    expect(error).toBeInstanceOf(MedevioError);
    expect(error).toMatchObject({ status: 502, code: "HTTP_502" });
  });

  it("treats a success without a JSON data body as a MedevioError", async () => {
    const notJson = createMedevioClient(
      config,
      async () => new Response("<html>maintenance</html>", { status: 200 }),
    );
    const noData = createMedevioClient(
      config,
      fakeFetch(200, { items: [] }).fetch,
    );

    expect(await failure(notJson.get("/tags"))).toMatchObject({
      status: 200,
      code: "UNEXPECTED_RESPONSE",
    });
    expect(await failure(noData.get("/tags"))).toMatchObject({
      status: 200,
      code: "UNEXPECTED_RESPONSE",
    });
  });
});
