# 04 · Freed slots and candidates

Status: first pass done (2026-12-13); the pause is the second pass

## What to build
Pure, tested domain functions plus the API reads behind them: freed slots (from a patient's
cancellation or own move announced by webhook, or freed by our move; still free
per available slots, next 60 days, cancelled after the switch-on date, not starting within the
lead time), candidates per ADR-002 with appointments up to 6 months ahead, the queue,
ranking (tagged by time of interest: our "jste v pořadí" message, else the request's creation;
then latest appointment first), skips (opt-out, series,
sister clinics, payment, group slots), one request per patient. At most 10 freed slots per run,
nearest first. All times in Europe/Prague, DST included. A dry-run endpoint returns what a run
would send. A request's done state is not a skip (clinic-booked requests are done at once; see
the spec's "Done requests"). Run on a schedule, it later becomes the dry-run pilot on the roadmap.

Calendar (ADR-002): a candidate's appointment has the freed slot's request type and primary
calendar; additional calendars are ignored and free slots are searched in that calendar only. A
tagged request without an appointment fits any calendar its type allows; one with an appointment
in another calendar is out. The test clinic has one shared calendar and the API cannot create
another, so only unit tests show the filter; the dry run cannot.

Second pass, after the first end-to-end move: the 7-day pause skip.

## Done when
- [x] Unit tests cover ranking, queue order, skips and the 3-hour cut-off.
- [x] Unit tests with two calendars: an appointment in the other calendar is not a candidate, nor
      one of another eligible type; a tagged request without an appointment is; a tagged request
      with an appointment in the other calendar is not.
- [x] Dry run against the test clinic lists the seeded freed slot with the expected candidates.

## Blocked by
02.

## Result (2026-12-13)
- `planRun(snapshot, trigger, config)` in `src/lib/planner/`: freed slots, candidates, queue,
  ranking and skips as pure functions, tested through that one seam (`run.test.ts`);
  `runConfigFromEnv` reads `ELIGIBLE_REQUEST_TYPE_IDS`, `ACTIVE_SINCE`, `MIN_LEAD_HOURS`.
- The Medevio reads live in `src/lib/run/read-snapshot.ts`; `/api/dry-run` (behind the clinic
  link) and `pnpm dry-run [reservation id]` print what a run would offer. Without an id it is the
  sweep; with one it plays the webhook announcing that patient's cancellation.
- Rules settled while building:
  - Time of interest is our *first* "jste v pořadí" message (STAFF, sent through the API), so a
    second late acceptance never costs a place; else the request's creation.
  - Opt-out holds for the patient: a tag on any request skips all of their requests.
  - The patient whose cancellation freed the slot is never its candidate.
  - A tagged request whose only appointment has passed is skipped ("appointment-passed").
  - A series is more than one active appointment ahead; such a request is skipped.
  - Payment: Medevio leaves requests awaiting payment out of its request search; the reservation
    search does not say, so a payment in `UNPAID` or `PARTIALLY_PAID` is skipped too.
  - Group slots are seen only on the slot: a time free only as a group event's seat is left. The
    API shows no group on a candidate's own appointment.
  - A time cancelled twice (booked and freed again, as in 02's cycle 3) is one freed slot.
  - The 60 days and 6 months count on the Prague calendar; the lead time counts real hours, so a
    clock change never brings a slot closer than 3 hours.
  - A slot our move freed is found by the note on the moved reservation: "přesunuto z termínu
    D. M. RRRR H:MM" (`movedFromNote` in `marks.ts`, which 06 must write).
- Dry run against the test clinic (2026-12-13, eligible "Objednání vyšetření", `ACTIVE_SINCE`
  2026-12-13): the sweep left both cancelled times as `not-announced`. Announcing cycle 3's
  cancellation (Mon 14 Dec 12:30, freed twice, one slot) listed eight candidates: Hana and Ivana
  (queue, by creation), then Petr 25 Jan, Jana, Martin, Alena, Tomáš, Lucie 21 Dec. Karel's
  follow-up and Eva are not candidates.
- A move, the patient's (`/reschedule`) or ours (`/reschedule-by-clinic`), cancels the old
  reservation and books a new one with `previousReservationId` (OpenAPI 1.0.46), so the old time
  is a cancelled reservation like any other: 08 announces the `previousReservationId`.
- Known gaps: an untagged candidate's appointments are read in the freed slot's calendar up to 6
  months, so a series with its other appointment in another calendar or further ahead is not
  seen. `?reservation=` takes a reservation id, not a clinic or patient (rule 2), read-only and
  behind the clinic link.
- Needed in `.env.local` and on Vercel: `ELIGIBLE_REQUEST_TYPE_IDS` and `ACTIVE_SINCE`; the run
  refuses to start without them.
- `ACTIVE_SINCE` stays required (Pavel, 2026-12-13). Since ADR-003 the sweep never starts an
  unknown cancellation, so today it catches only a late or replayed webhook. It becomes the main
  guard once anything reads history: the sweep starting cancellations again (spec's open question
  on the reason text) or a dry-run pilot in a real clinic. A missing value would mean no limit, a
  worse production default than one line at install.
- For 05: the sweep also has to keep going with slots already offered (from our offer messages).
