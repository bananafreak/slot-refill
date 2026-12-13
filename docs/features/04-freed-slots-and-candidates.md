# 04 · Freed slots and candidates

Status: todo

## What to build
Pure, tested domain functions plus the API reads behind them: freed slots (from a patient's
cancellation or own move announced by webhook, or freed by our move; still free
per available slots, next 60 days, cancelled after the switch-on date, not starting within the
lead time), candidates per ADR-002 with appointments up to 6 months ahead, the queue,
"the same doctor" as the same primary calendar as the freed slot (ADR-002; the test clinic has one
calendar, so only unit tests with two calendars show the filter), ranking (tagged by time of interest: our "jste v pořadí" message, else the request's creation;
then latest appointment first), skips (opt-out, series,
sister clinics, payment, group slots), one request per patient. At most 10 freed slots per run,
nearest first. All times in Europe/Prague, DST included. A dry-run endpoint returns what a run
would send. A request's done state is not a skip (clinic-booked requests are done at once; see
the spec's "Done requests"). Run on a schedule, it later becomes the dry-run pilot on the roadmap.

Second pass, after the first end-to-end move: the 7-day pause skip.

## Done when
- [ ] Unit tests cover ranking, queue order, skips and the 3-hour cut-off.
- [ ] Dry run against the test clinic lists the seeded freed slot with the expected candidates.

## Blocked by
02.
