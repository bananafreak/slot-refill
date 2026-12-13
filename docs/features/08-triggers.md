# 08 · Schedule and webhook

Status: first pass built (2026-12-13); not deployed, the webhook not yet subscribed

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

## Result (2026-12-13, first pass, not deployed)
- Webhook: `POST /api/webhook/<RUN_SECRET>` (`src/app/api/webhook/[secret]/route.ts`); a wrong
  segment answers 404. A secret path segment, not a header: it works whatever the webhook form
  allows.
- No HMAC check yet: Medevio documents neither the signature nor the payload (spec: open
  questions). Every delivery logs its shape (keys, event names, `changeType`; ids, times and text
  replaced by their kind) and its header names, so the first delivery shows which header signs it.
- `readWebhook` (`src/lib/webhook.ts`, tests in `webhook.test.ts`) needs one `changeType`
  anywhere in the body and reads reservation ids under the names the API uses: a patient's
  cancellation announces `reservationId` / `reservation.id`, a patient's change of time only
  `previousReservationId` / `previousReservation.id`. Never the reservation a cancelled one
  replaced: the clinic may have moved it. A body that fits neither runs nothing (`no-ids`, the
  shape is logged): a lost slot is the smaller harm (ADR-003). `…ByDoctor`, our own moves
  included, answers 200 `ignored`. `Trigger` `announced` now carries `reservationIds`.
- A failed step or run answers 500, so Medevio delivers again; the run is idempotent. The run is
  inline: if Medevio's timeout is shorter than a run, it will retry while the first run goes on
  (the known gap of two runs at once, ticket 05).
- Sweep: Vercel Schedule `sweep` in `vercel.json`, `*/15 * * * *`, Europe/Prague, private
  function target `api/sweep` (`src/app/api/sweep/route.ts`, `@vercel/schedules`
  `handleSchedule`). Hobby jitter is 15 minutes. Failed steps throw, so the execution history
  shows 500; function targets are not retried, the next sweep is.
- "Zkontrolovat teď", the webhook and the sweep call `runFromEnv` (one log line per run, counts
  only; `runSummary` tested in `offer-run.test.ts`).
- Checked locally (`next start`, invented payloads that start no run): wrong secret 404, a clinic's
  cancellation 200 ignored with the patient's name logged as `<text>`, a non-JSON body 400, the
  sweep route without the scheduler's headers 400.

## Next (needs Pavel)
1. Set `RUN_SECRET` on Vercel (production), push, check the deployment: the build accepts the
   schedule, `POST /api/sweep` from outside does not run a sweep, the Schedules tab lists `sweep`.
2. In the test clinic, subscribe both webhooks (if the form takes a header, a header beats the
   path: the path shows in Vercel's request logs) to `<APP_URL>/api/webhook/<RUN_SECRET>`.
3. `pnpm seed:cancel --go` (a patient's cancellation), then read the first delivery's shape in the
   logs into this ticket and add the HMAC check if a signature header shows up.
