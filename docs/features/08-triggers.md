# 08 · Schedule and webhook

Status: todo

## What to build
The run endpoint for the Medevio webhook, protected by `RUN_SECRET` (a header if the webhook form
allows one, else a secret path segment). The clinic subscribes to "Zrušení termínu požadavku"
(`PatientRequestReservationCanceled`); the run keeps `reservationCancelledByPatient` and ignores
`reservationCancelledByDoctor`. Delivery is at least once, so the run stays idempotent. The first
delivery's shape (ids only, no personal data) goes into this ticket.

The sweep runs on a Vercel Schedule with a private function target every 15 minutes (the Hobby
limit; jitter up to 15 minutes), timezone Europe/Prague.

## Done when
- [ ] A patient cancellation leads to offers without anyone opening the app.
- [ ] A clinic cancellation sends nothing.
- [ ] The schedule's execution history shows sweeps every 15 minutes.

## Blocked by
05; the deployed URL for the webhook form.
