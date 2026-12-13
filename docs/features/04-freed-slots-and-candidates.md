# 04 · Freed slots and candidates

Status: todo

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
- [ ] Unit tests cover ranking, queue order, skips and the 3-hour cut-off.
- [ ] Unit tests with two calendars: an appointment in the other calendar is not a candidate, nor
      one of another eligible type; a tagged request without an appointment is; a tagged request
      with an appointment in the other calendar is not.
- [ ] Dry run against the test clinic lists the seeded freed slot with the expected candidates.

## Blocked by
02.
