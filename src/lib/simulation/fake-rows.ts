import type { FakeRequest, FakeReservation, FakeState } from "./fake-state.ts";

// The fake Medevio's answers in the API's shapes (OpenAPI 1.0.46): the fields the adapter reads.

export function requestFields(state: FakeState, request: FakeRequest) {
  const patient = state.patientOf(request);
  return {
    id: request.id,
    patientId: request.patientId,
    createdAt: request.createdAt,
    doneAt: request.doneAt,
    clinicId: request.inClinic ? state.clinic.id : "sister-clinic",
    userECRF: { id: request.typeId },
    tags: request.tagIds.map((id) => ({ id })),
    payment: request.paymentStatus ? { status: request.paymentStatus } : null,
    patient: { name: patient.name, surname: patient.surname },
  };
}

export function requestDetail(state: FakeState, request: FakeRequest) {
  return {
    ...requestFields(state, request),
    reservations: state.reservations
      .filter((r) => r.requestId === request.id)
      .map(reservationRow),
  };
}

export const reservationRow = (r: FakeReservation) => ({
  id: r.id,
  calendarId: r.calendarId,
  start: r.start,
  end: r.end,
  createdAt: r.createdAt,
  canceledAt: r.canceledAt,
  canceledReason: r.canceledAt ? "MANUAL" : null,
  note: r.note,
  patientRequestId: r.requestId,
});

export function page<T>(rows: T[], body: Record<string, unknown>): T[] {
  const pagination = (body.pagination ?? {}) as {
    limit?: number;
    offset?: number;
  };
  const offset = pagination.offset ?? 0;
  return rows.slice(offset, offset + (pagination.limit ?? 100));
}
