# 08 · Schedule and webhook

Status: done (2026-12-13)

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
- [x] A patient cancellation leads to offers without anyone opening the app (2026-12-13, see
      Live).
- [x] A clinic cancellation sends nothing (2026-12-13: webhook ignored it; no offer of the time
      since, the sweep fix deployed).
- [x] A patient moving their own appointment frees the old time and it gets offered (2026-12-13:
      freed live; not offered then, every candidate held an open offer from that day. The offers
      after a freeing are the path the patient's cancellation checked live; Pavel accepted it).
- [x] The schedule's execution history shows sweeps every 15 minutes (Pavel, 2026-12-13, log).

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

## Next (done 2026-12-13)
1. Set `RUN_SECRET` on Vercel (production), push, check the deployment: the build accepts the
   schedule, `POST /api/sweep` from outside does not run a sweep, the Schedules tab lists `sweep`.
2. In the test clinic, subscribe both webhooks (if the form takes a header, a header beats the
   path: the path shows in Vercel's request logs) to `<APP_URL>/api/webhook/<RUN_SECRET>`.
3. `pnpm seed:cancel --go` (a patient's cancellation), then read the first delivery's shape in the
   logs into this ticket and add the HMAC check if a signature header shows up.

## Live (2026-12-13)
- Deployed from `main`; Vercel lists the schedule `sweep` every 15 minutes. From outside,
  `POST /api/sweep` answers 404, also with forged schedule headers. The webhook answers 404 to a
  wrong secret and 200 `ignored` to a clinic's change.
- Both webhooks subscribed. Seeded Eva's appointment (Tue 15 Dec 9:30) and cancelled it on her
  behalf at 15:11:16 UTC; the delivery came at 15:11:17 (`User-Agent: Medevio-Webhook/1.0`), the
  run took 4.2 s and stored five offers at 15:11:18–20, tagged, done requests done again (400
  `NO_RECIPIENT` as before: the test patients have no channel).
- First delivery's shape (values replaced by their kind):
  ```json
  {"event":"PatientRequestReservationCanceled","clinicId":"<id>","timestamp":"<time>",
   "data":{"patientRequestId":"<id>","patientId":"<id>","reservationId":"<id>",
           "changeType":"reservationCancelledByPatient","reservationStart":"<time>",
           "reservationEnd":"<time>","originalStart":null,"changedBy":"<id>","changedAt":"<time>"}}
  ```
- No signature: the headers are Vercel's, Sentry's and standard ones only. The secret path is the
  only check; the HMAC requirement is void unless Medevio adds one.
- The reader now reads that shape (`data.changeType`, `data.reservationId`). A patient's change
  of time also announces the request's appointment at `data.originalStart` (`changedFrom`): which
  reservation `reservationId` names on a change is not known until the first one arrives. Only a
  cancelled reservation frees a slot either way. `pnpm seed:reschedule [--go]` moves Lucie's
  appointment a week or more later on her behalf to fire it.
- A clinic's cancellation (Petr, 14 Dec 12:30, 15:16 UTC): the webhook ignored it, nothing was
  sent. But the sweep would have offered it: that time had offers from an earlier freeing, and
  the sweep took any offer of the time as "already offered". Fixed: offers and our moves count only
  from the time's last freeing (`freedAt`), and so does the wave's "offered before".
- Known gap: when the clinic cancels the appointment our move brought a patient to, the time that
  move freed (Petr's 25 Jan) is no longer offered: his request has no active appointment left, so
  the run never reads it. Needs the run to read the requests of freed times; second pass.
- A patient's change of time (Lucie, 21 Dec 12:00 → 28 Dec 12:30, 15:27:30 UTC, `pnpm
  seed:reschedule --go`): `PatientRequestReservationChanged`, the same shape as the
  cancellation with `originalStart` set, no signature. The run took the old time as announced
  (`freed slots 2`: it and the 15 Dec slot already offered) and sent nothing: the four candidates
  all held an open offer from the same day. Which reservation `reservationId` names on a change
  stays unknown (the log hides values); `changedFrom` covers either.
- Decision recorded in ADR-005 (secret path, the fields Medevio sends, no signature).
