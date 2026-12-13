# 08 · Schedule and webhook

Status: todo

## What to build
The run endpoint for the Medevio webhook, protected by `RUN_SECRET` (a header if the webhook form
allows one, else a secret path segment), checking the HMAC signature Medevio adds. The clinic
subscribes to "Zrušení termínu požadavku" (`PatientRequestReservationCanceled`, keep
`reservationCancelledByPatient`) and "Změna termínu požadavku" (`PatientRequestReservationChanged`,
keep `reservationChangedByPatient`: the old time is freed); `…ByDoctor`, including our own moves, is
ignored. Delivery is at least once, so the run stays idempotent. The first
delivery's shape (ids only, no personal data) goes into this ticket.

The sweep runs on a Vercel Schedule with a private function target every 15 minutes (the Hobby
limit; jitter up to 15 minutes), timezone Europe/Prague. It keeps going only with slots already
offered and slots freed by our moves; it never starts an unknown cancellation (ADR-003).

## Done when
- [ ] A patient cancellation leads to offers without anyone opening the app.
- [ ] A clinic cancellation sends nothing.
- [ ] A patient moving their own appointment frees the old time and it gets offered.
- [ ] The schedule's execution history shows sweeps every 15 minutes.

## Blocked by
05; the deployed URL for the webhook form.
