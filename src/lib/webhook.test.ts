import { describe, expect, it } from "vitest";
import { deliveryShape, readWebhook } from "./webhook.ts";

// Deliveries in the shape Medevio sent on 2026-12-13 (ticket 08, Live); the values are invented.

const RESERVATION = "5f0c6f3e-2b1a-4c5d-9e8f-0a1b2c3d4e5f";
const PREVIOUS = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
const REQUEST = "1b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e";
const OLD_START = "2027-01-25T11:00:00.000Z";

const delivery = (
  event: string,
  data: Record<string, unknown>,
): Record<string, unknown> => ({
  event,
  clinicId: "0c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f",
  timestamp: "2026-12-13T15:11:17.000Z",
  data: {
    patientRequestId: REQUEST,
    patientId: "2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f",
    reservationId: RESERVATION,
    reservationStart: "2026-12-15T08:30:00.000Z",
    reservationEnd: "2026-12-15T09:00:00.000Z",
    originalStart: null,
    changedBy: "3d4e5f6a-7b8c-4d9e-8f0a-2b3c4d5e6f7a",
    changedAt: "2026-12-13T15:11:16.000Z",
    ...data,
  },
});

describe("readWebhook", () => {
  it("runs for the reservation a patient cancelled", () => {
    expect(
      readWebhook(
        delivery("PatientRequestReservationCanceled", {
          changeType: "reservationCancelledByPatient",
        }),
      ),
    ).toEqual({
      run: true,
      changeType: "reservationCancelledByPatient",
      trigger: { kind: "announced", reservationIds: [RESERVATION] },
    });
  });

  it("runs for the old time of a patient's change of time: the request's appointment at the original start", () => {
    expect(
      readWebhook(
        delivery("PatientRequestReservationChanged", {
          changeType: "reservationChangedByPatient",
          originalStart: OLD_START,
        }),
      ),
    ).toEqual({
      run: true,
      changeType: "reservationChangedByPatient",
      trigger: {
        kind: "announced",
        reservationIds: [RESERVATION],
        changedFrom: { requestId: REQUEST, start: OLD_START },
      },
    });
  });

  it.each([
    "reservationCancelledByDoctor",
    "reservationChangedByDoctor",
  ])("ignores the clinic's change (%s), our own moves included", (changeType) => {
    expect(
      readWebhook(
        delivery("PatientRequestReservationCanceled", { changeType }),
      ),
    ).toEqual({ run: false, changeType, reason: "not-the-patient" });
  });

  it("ignores a delivery without a change type, or not an object", () => {
    expect(readWebhook(delivery("PatientRequestCreated", {}))).toMatchObject({
      run: false,
      reason: "no-change-type",
    });
    expect(readWebhook("not json")).toMatchObject({
      run: false,
      reason: "no-change-type",
    });
  });

  it("ignores a patient's change that names no reservation", () => {
    expect(
      readWebhook(
        delivery("PatientRequestReservationCanceled", {
          changeType: "reservationCancelledByPatient",
          reservationId: null,
        }),
      ),
    ).toEqual({
      run: false,
      changeType: "reservationCancelledByPatient",
      reason: "no-ids",
    });
  });
});

describe("deliveryShape", () => {
  it("keeps the keys and the event names, and replaces every other value by its kind", () => {
    expect(
      deliveryShape({
        event: "PatientRequestReservationCanceled",
        changeType: "reservationCancelledByPatient",
        reservationId: RESERVATION,
        canceledAt: "2026-12-14T09:30:00.000Z",
        patient: { name: "Eva", surname: "Nováková", age: 41, active: true },
        tags: [{ id: PREVIOUS }],
        note: null,
      }),
    ).toEqual({
      event: "PatientRequestReservationCanceled",
      changeType: "reservationCancelledByPatient",
      reservationId: "<id>",
      canceledAt: "<time>",
      patient: {
        name: "<text>",
        surname: "<text>",
        age: "<number>",
        active: "<boolean>",
      },
      tags: [{ id: "<id>" }],
      note: null,
    });
  });
});
