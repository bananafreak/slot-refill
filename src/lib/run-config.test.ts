import { describe, expect, it } from "vitest";
import { runConfigFromEnv } from "./run-config.ts";

const ENV = {
  ELIGIBLE_REQUEST_TYPE_IDS: " type-a, type-b ,",
  ACTIVE_SINCE: "2026-12-13T10:00",
  MIN_LEAD_HOURS: "4",
};

describe("runConfigFromEnv", () => {
  it("reads eligible types, the switch-on date as Prague time and the lead time", () => {
    expect(runConfigFromEnv(ENV)).toEqual({
      eligibleTypeIds: ["type-a", "type-b"],
      activeSince: new Date("2026-12-13T09:00:00Z"),
      minLeadHours: 4,
      stopped: false,
      waves: { size: 3, urgentSize: 5, urgentHours: 48 },
    });
  });

  it("reads the stop switch and the wave sizes", () => {
    const config = runConfigFromEnv({
      ...ENV,
      STOPPED: "true",
      WAVE_SIZE: "2",
      WAVE_SIZE_URGENT: "4",
      URGENT_HOURS: "24",
    });
    expect(config.stopped).toBe(true);
    expect(config.waves).toEqual({ size: 2, urgentSize: 4, urgentHours: 24 });
    expect(runConfigFromEnv({ ...ENV, STOPPED: "false" }).stopped).toBe(false);
  });

  it("refuses to run on a stop switch or wave size it cannot read, rather than guess", () => {
    expect(() => runConfigFromEnv({ ...ENV, STOPPED: "yes" })).toThrow(
      /STOPPED/,
    );
    expect(() => runConfigFromEnv({ ...ENV, WAVE_SIZE: "0" })).toThrow(
      /WAVE_SIZE/,
    );
    expect(() => runConfigFromEnv({ ...ENV, WAVE_SIZE_URGENT: "2.5" })).toThrow(
      /WAVE_SIZE_URGENT/,
    );
    expect(() => runConfigFromEnv({ ...ENV, URGENT_HOURS: "-1" })).toThrow(
      /URGENT_HOURS/,
    );
  });

  it("reads a switch-on date in summer as summer time, and a bare date as Prague midnight", () => {
    expect(
      runConfigFromEnv({ ...ENV, ACTIVE_SINCE: "2027-06-01T10:00" })
        .activeSince,
    ).toEqual(new Date("2027-06-01T08:00:00Z"));
    expect(
      runConfigFromEnv({ ...ENV, ACTIVE_SINCE: "2026-12-13" }).activeSince,
    ).toEqual(new Date("2026-12-12T23:00:00Z"));
  });

  it("keeps an explicit offset", () => {
    expect(
      runConfigFromEnv({ ...ENV, ACTIVE_SINCE: "2026-12-13T10:00:00Z" })
        .activeSince,
    ).toEqual(new Date("2026-12-13T10:00:00Z"));
  });

  it("takes the clinic's saved choice of types over the variable, which may then be empty", () => {
    expect(runConfigFromEnv(ENV, ["type-c"]).eligibleTypeIds).toEqual([
      "type-c",
    ]);
    expect(
      runConfigFromEnv({ ...ENV, ELIGIBLE_REQUEST_TYPE_IDS: "" }, ["type-c"])
        .eligibleTypeIds,
    ).toEqual(["type-c"]);
  });

  it("takes 3 hours when no lead time is set", () => {
    const { MIN_LEAD_HOURS: _, ...env } = ENV;
    expect(runConfigFromEnv(env).minLeadHours).toBe(3);
  });

  it("refuses to run without a switch-on date or eligible types, so old cancellations never go out", () => {
    expect(() => runConfigFromEnv({ ...ENV, ACTIVE_SINCE: "" })).toThrow(
      /ACTIVE_SINCE/,
    );
    expect(() =>
      runConfigFromEnv({ ...ENV, ACTIVE_SINCE: "13. 12. 2026" }),
    ).toThrow(/ACTIVE_SINCE/);
    expect(() =>
      runConfigFromEnv({ ...ENV, ACTIVE_SINCE: "2026-13-45T10:00" }),
    ).toThrow(/ACTIVE_SINCE/);
    expect(() =>
      runConfigFromEnv({ ...ENV, ELIGIBLE_REQUEST_TYPE_IDS: " , " }),
    ).toThrow(/ELIGIBLE_REQUEST_TYPE_IDS/);
    expect(() => runConfigFromEnv({ ...ENV, MIN_LEAD_HOURS: "tři" })).toThrow(
      /MIN_LEAD_HOURS/,
    );
  });
});
