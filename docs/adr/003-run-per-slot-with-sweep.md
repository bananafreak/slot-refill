# ADR-003: One run handles one freed slot; webhook for speed, sweep for safety

Date: 2026-12-11 · Status: accepted · Amended 2026-12-14: the "Zkontrolovat teď" button is gone,
the schedule alone sweeps; the clinic page only reads.

## Decision
The core processes one freed slot. New freed slots enter only through two clinic webhooks:
`PatientRequestReservationCanceled` with `reservationCancelledByPatient` and
`PatientRequestReservationChanged` with `reservationChangedByPatient` (the patient moved their own
appointment and the old time is free). A successful move calls the core for the slot it freed. A
Vercel Schedule every 15 minutes (and, until 2026-12-14, a "Zkontrolovat teď" button) keeps going with slots already
offered and slots freed by our moves, in the next 60 days; they never start an unknown
cancellation.

## Why
- A webhook alone loses events while we are down, and its payload and retries are undocumented.
- Our own move fires `PatientRequestReservationChanged`, not `...Canceled`, so the accept starts
  the run for the freed later slot itself; waiting for the sweep could take half an hour.
- Next waves after an hour need something that wakes up on its own.
- The reservation data marks every cancellation `MANUAL`; only the webhook's `changeType` tells the
  patient from the clinic, so a sweep that started unknown cancellations would offer the slots of
  a doctor's absence. Losing a slot to a lost delivery is the smaller harm.
- Offers are idempotent (`clientMessageId` per offer), so processing a slot twice sends nothing.
- 60 days, not 14: a moved patient's old slot is often weeks away and must stay in reach.

## Rejected
- **Webhook only:** misses the chain, the next waves and any lost delivery.
- **An external scheduler every few minutes:** another service and secret to run; Vercel
  Schedules on Hobby (every 15 minutes, up to 15 minutes of jitter) is enough once the webhook
  and the accept carry the fast paths.
- **A doctor's click to send offers:** ongoing work for the clinic.
