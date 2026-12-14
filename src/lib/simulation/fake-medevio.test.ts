import { describe, expect, it } from "vitest";
import { MedevioError } from "../medevio/client.ts";
import { addPatient, inventedClinic, prague } from "./clinic.ts";
import { FakeMedevio } from "./fake-medevio.ts";

// The fake Medevio through the client interface the extension uses: the behaviours the spec's
// Further Notes and OpenAPI 1.0.46 state, which the scenarios rely on.

function setup() {
  let now = new Date(prague("2027-01-04T07:00"));
  const clinic = inventedClinic({ now: () => now });
  const fake = new FakeMedevio(clinic.state);
  const requestOf = (patientId: string) =>
    clinic.state.requests.find((r) => r.patientId === patientId)?.id as string;
  const reservationOf = (patientId: string) =>
    clinic.state.reservations.find(
      (r) => r.requestId === requestOf(patientId) && !r.canceledAt,
    )?.id as string;
  return {
    clinic,
    medevio: fake.client,
    requestOf,
    reservationOf,
    later: (local: string) => {
      now = new Date(prague(local));
    },
  };
}

const code = (promise: Promise<unknown>) =>
  promise.then(
    () => "ok",
    (error) => (error instanceof MedevioError ? error.code : String(error)),
  );

const move = (patientId: string, start: string, calendarId: string) => ({
  patientId,
  timeSlotInput: {
    start: prague(start),
    end: new Date(Date.parse(prague(start)) + 30 * 60_000).toISOString(),
    calendarId,
  },
  shouldSendNotification: true,
  note: "přesunuto",
  rejectOverlap: true,
});

describe("fake Medevio", () => {
  it("refuses a move onto a time another appointment holds, and a second move of the same original", async () => {
    const { clinic, medevio, reservationOf } = setup();
    const petr = addPatient(clinic, "Petr Vzorový", {
      exams: ["2027-01-19T09:00"],
    });
    addPatient(clinic, "Jana Vzorová", { exams: ["2027-01-12T09:00"] });
    const path = `/calendar/reservations/${reservationOf(petr)}/reschedule-by-clinic`;

    expect(
      await code(
        medevio.post(path, move(petr, "2027-01-12T09:00", clinic.calendarId)),
      ),
    ).toBe("CALENDAR_CAPACITY_EXCEEDED");
    expect(
      await code(
        medevio.post(path, move(petr, "2027-01-12T10:00", clinic.calendarId)),
      ),
    ).toBe("ok");
    expect(
      await code(
        medevio.post(path, move(petr, "2027-01-12T11:00", clinic.calendarId)),
      ),
    ).toBe("RESERVATION_ALREADY_CANCELED");
  });

  it("books over another appointment when the move does not ask to reject an overlap", async () => {
    const { clinic, medevio, reservationOf } = setup();
    const petr = addPatient(clinic, "Petr Vzorový", {
      exams: ["2027-01-19T09:00"],
    });
    addPatient(clinic, "Jana Vzorová", { exams: ["2027-01-12T09:00"] });
    const path = `/calendar/reservations/${reservationOf(petr)}/reschedule-by-clinic`;

    expect(
      await code(
        medevio.post(path, {
          ...move(petr, "2027-01-12T09:00", clinic.calendarId),
          rejectOverlap: false,
        }),
      ),
    ).toBe("ok");
  });

  it("stores a message to a patient without a channel, answers NO_RECIPIENT and leaves a done request done", async () => {
    const { clinic, medevio, requestOf } = setup();
    const eva = addPatient(clinic, "Eva Vzorová", {
      exams: ["2027-01-19T09:00"],
      unreachable: true,
    });
    const path = `/patientRequests/${requestOf(eva)}`;

    expect(
      await code(
        medevio.post(`${path}/messages`, {
          clientMessageId: "a",
          text: "Dobrý den",
        }),
      ),
    ).toBe("NO_RECIPIENT");
    const thread = await medevio.get<{ text: string }[]>(
      `${path}/messages?limit=100`,
    );
    const request = await medevio.get<{ doneAt: string | null }>(path);

    expect(thread.map((m) => m.text)).toEqual(["Dobrý den"]);
    expect(request.doneAt).not.toBeNull();
  });

  it("reopens a done request with a message, and sends nothing for a repeated client message id", async () => {
    const { clinic, medevio, requestOf } = setup();
    const eva = addPatient(clinic, "Eva Vzorová", {
      exams: ["2027-01-19T09:00"],
    });
    const path = `/patientRequests/${requestOf(eva)}`;
    const send = (text: string) =>
      medevio.post(`${path}/messages`, { clientMessageId: "offer:1", text });

    await send("První");
    await send("Druhý");
    const thread = await medevio.get<{ text: string }[]>(
      `${path}/messages?limit=100`,
    );
    const request = await medevio.get<{ doneAt: string | null }>(path);

    expect(thread.map((m) => m.text)).toEqual(["První"]);
    expect(request.doneAt).toBeNull();
  });

  it("offers a cancelled time as an available slot again, and a booked one not", async () => {
    const { clinic, medevio, reservationOf } = setup();
    const eva = addPatient(clinic, "Eva Vzorová", {
      exams: ["2027-01-12T09:00"],
    });
    const search = () =>
      medevio.post<{ start: string }[]>("/calendar/available-slots/search", {
        userECRFId: clinic.examId,
        filter: {
          calendarIds: [clinic.calendarId],
          since: prague("2027-01-12T08:00"),
          until: prague("2027-01-12T10:00"),
        },
      });
    const starts = async () => (await search()).map((s) => s.start);

    expect(await starts()).not.toContain(prague("2027-01-12T09:00"));
    clinic.state.cancelByPatient(reservationOf(eva));
    expect(await starts()).toContain(prague("2027-01-12T09:00"));
  });
});
