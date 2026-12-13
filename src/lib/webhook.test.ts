import { describe, expect, it } from "vitest";
import { deliveryShape, readWebhook } from "./webhook.ts";

// Medevio does not document the payload (spec: open questions), so these deliveries are invented:
// what the reader relies on is a `changeType` and the reservation ids somewhere in the body.

const RESERVATION = "5f0c6f3e-2b1a-4c5d-9e8f-0a1b2c3d4e5f";
const PREVIOUS = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
const OTHER = "1b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e";

describe("readWebhook", () => {
  it("runs for the reservation a patient cancelled", () => {
    expect(
      readWebhook({
        type: "PatientRequestReservationCanceled",
        changeType: "reservationCancelledByPatient",
        reservationId: RESERVATION,
      }),
    ).toEqual({
      run: true,
      changeType: "reservationCancelledByPatient",
      trigger: { kind: "announced", reservationIds: [RESERVATION] },
    });
  });

  it("runs for only the old reservation of a patient's change of time, wherever the body nests it", () => {
    expect(
      readWebhook({
        event: "PatientRequestReservationChanged",
        data: {
          changeType: "reservationChangedByPatient",
          reservation: { id: RESERVATION, previousReservationId: PREVIOUS },
        },
      }),
    ).toEqual({
      run: true,
      changeType: "reservationChangedByPatient",
      trigger: { kind: "announced", reservationIds: [PREVIOUS] },
    });
    expect(
      readWebhook({
        changeType: "reservationChangedByPatient",
        reservationId: RESERVATION,
        previousReservation: { id: PREVIOUS },
      }),
    ).toMatchObject({ trigger: { reservationIds: [PREVIOUS] } });
  });

  it("never announces the reservation a cancelled one replaced: the clinic may have moved it", () => {
    expect(
      readWebhook({
        changeType: "reservationCancelledByPatient",
        reservation: { id: RESERVATION, previousReservationId: PREVIOUS },
        patientRequestId: OTHER,
      }),
    ).toMatchObject({ trigger: { reservationIds: [RESERVATION] } });
  });

  it.each([
    "reservationCancelledByDoctor",
    "reservationChangedByDoctor",
  ])("ignores the clinic's change (%s), our own moves included", (changeType) => {
    expect(readWebhook({ changeType, reservationId: RESERVATION })).toEqual({
      run: false,
      changeType,
      reason: "not-the-patient",
    });
  });

  it("ignores a delivery without a single change type", () => {
    expect(readWebhook({ reservationId: RESERVATION })).toMatchObject({
      run: false,
      reason: "no-change-type",
    });
    expect(
      readWebhook({
        changeType: "reservationCancelledByPatient",
        other: { changeType: "reservationCancelledByDoctor" },
        reservationId: RESERVATION,
      }),
    ).toMatchObject({ run: false, reason: "no-change-type" });
    expect(readWebhook("not json")).toMatchObject({
      run: false,
      reason: "no-change-type",
    });
  });

  it("ignores a patient's change that names no reservation where it looks for one", () => {
    expect(
      readWebhook({
        changeType: "reservationCancelledByPatient",
        patientRequestId: OTHER,
      }),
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
