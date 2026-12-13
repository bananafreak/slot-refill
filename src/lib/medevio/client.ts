import "server-only";

// The Medevio API client. Server-only: it holds the clinic API key (ADR-001), which must never
// reach a client component, a log line or an error message.

export type MedevioConfig = {
  baseUrl: string;
  clinicSlug: string;
  apiKey: string;
};

const ENV_NAMES = {
  baseUrl: "MEDEVIO_API_BASE_URL",
  clinicSlug: "MEDEVIO_CLINIC_SLUG",
  apiKey: "MEDEVIO_API_KEY",
} as const;

export function medevioConfigFromEnv(
  env: Record<string, string | undefined> = process.env,
): MedevioConfig {
  const missing = Object.values(ENV_NAMES).filter((name) => !env[name]);
  if (missing.length > 0) {
    throw new Error(`Medevio is not configured: set ${missing.join(", ")}`);
  }
  return {
    baseUrl: (env[ENV_NAMES.baseUrl] as string).replace(/\/+$/, ""),
    clinicSlug: env[ENV_NAMES.clinicSlug] as string,
    apiKey: env[ENV_NAMES.apiKey] as string,
  };
}

/** A failed Medevio call: the API's `{ error, code, details }`, or the bare HTTP status. */
export class MedevioError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.name = "MedevioError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

type ErrorBody = { error?: unknown; code?: unknown; details?: unknown };

async function toMedevioError(
  response: Response,
  where: string,
  apiKey: string,
): Promise<MedevioError> {
  // The body comes from the server; make sure it cannot carry the key onwards.
  const raw = (await response.text()).replaceAll(apiKey, "[redacted]");
  const body = parseJson(raw) as ErrorBody | null;
  const code =
    typeof body?.code === "string" ? body.code : `HTTP_${response.status}`;
  const text =
    typeof body?.error === "string" ? body.error : response.statusText;
  return new MedevioError(
    response.status,
    code,
    `Medevio ${response.status} ${code} on ${where}${text ? `: ${text}` : ""}`,
    body?.details,
  );
}

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

export type MedevioClient = {
  /** GET a path under the clinic, e.g. `/tags?type=patient_request`. */
  get<T>(path: string): Promise<T>;
  /** POST a JSON body to a path under the clinic, e.g. `/calendar/search`. */
  post<T>(path: string, body: unknown): Promise<T>;
  /** PUT a path under the clinic without a body, e.g. marking a request done. */
  put<T>(path: string): Promise<T>;
  /** PATCH a JSON body to a path under the clinic, e.g. a request's tags. */
  patch<T>(path: string, body: unknown): Promise<T>;
  /** DELETE a path under the clinic, e.g. the test clinic's patients (destructive). */
  delete<T>(path: string): Promise<T>;
  /** The user the API key belongs to: the cheapest check that the key works. */
  me(): Promise<{ id: string }>;
  /** The clinic the extension runs under (`GET /clinics/{clinicSlug}`). */
  clinic(): Promise<Clinic>;
};

/** The clinic fields the extension uses; the API returns more (address, opening hours). */
export type Clinic = { id: string; slug: string; name: string };

export function createMedevioClient(
  config: MedevioConfig,
  fetch: Fetch = globalThis.fetch,
): MedevioClient {
  const root = `${config.baseUrl}/external/v1`;
  const clinic = `${root}/clinics/${encodeURIComponent(config.clinicSlug)}`;

  async function call<T>(
    method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
    base: string,
    path: string,
    body?: unknown,
  ): Promise<T> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${config.apiKey}`,
      Accept: "application/json",
    };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const response = await fetch(`${base}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
    if (!response.ok) {
      throw await toMedevioError(response, `${method} ${path}`, config.apiKey);
    }
    const json = parseJson(await response.text());
    if (!json || typeof json !== "object" || !("data" in json)) {
      throw new MedevioError(
        response.status,
        "UNEXPECTED_RESPONSE",
        `Medevio ${response.status} on ${method} ${path}: no data in the response`,
      );
    }
    return json.data as T;
  }

  return {
    get: (path) => call("GET", clinic, path),
    post: (path, body) => call("POST", clinic, path, body),
    put: (path) => call("PUT", clinic, path),
    patch: (path, body) => call("PATCH", clinic, path, body),
    delete: (path) => call("DELETE", clinic, path),
    me: () => call("GET", root, "/user/me"),
    clinic: () => call("GET", clinic, ""),
  };
}
