# ADR-005: The webhook trusts a secret path and reads the fields Medevio sends

Date: 2026-12-13 · Status: accepted

## Decision
The Medevio webhook posts to `/api/webhook/<RUN_SECRET>`; a wrong segment answers 404. The run
reads `data.changeType`, `data.reservationId` and, for a patient's change of time, the request's
appointment at `data.originalStart`; only a cancelled reservation frees a slot.

## Why
- Medevio signs nothing: the first deliveries carried no signature header (ticket 08, Live), so
  an HMAC check has nothing to check.
- A path segment works whatever the webhook form allows.
- Reading named fields cannot announce a time the clinic freed; a lost slot is the smaller harm
  (ADR-003).
- On a change of time it is not known whether `reservationId` names the old or the new
  reservation; the request and `originalStart` find the old one either way.

## Rejected
- **HMAC signature check** (the ticket's first plan): Medevio sends no signature.
- **Secret in a header:** not needed once the path works; the path shows in Vercel's request
  logs, which only the project's members read.
- **Announcing every id in the body** (the first pass, before the shape was known): a cancelled
  reservation's `previousReservationId` could name a time the clinic moved, and the run would
  offer it.
