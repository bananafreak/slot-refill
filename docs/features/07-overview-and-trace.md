# 07 · Overview and trace

Status: first pass done (2026-12-13)

## What to build
The clinic overview, built for the questions a clinic actually asks:
- **What did it bring?** Numbers on top for the chosen period, value first: how far chains
  pushed the free time out (ADR-009; chains whose last freed slot is still free show as awaiting), share of freed slots
  refilled, average time from freed to refilled, patients moved earlier and days gained. Then the
  burden on patients: messages per move, late accepts, opt-outs.
- **What happened to this slot?** One row per freed slot: who cancelled (or which move freed it),
  how many were offered, the result (refilled by whom and how fast, or the current wave), late
  accepts. Expanding a row shows its steps: offers, declines, opt-outs, the move, queue joins.
- **A patient calls the front desk.** Search by patient: only the slots that involve them, with
  their steps highlighted.

Also: clinic, running or stopped, last run, eligible types (read-only), and the "Zkontrolovat teď"
button. Derived from Medevio on load (ADR-004). No filter by event type: grouping by slot and the
patient search cover it.

## Done when
- [x] The demo run reads end to end: numbers, one row per freed slot, steps on expand.
- [x] Searching a test patient shows only their slots and highlights their steps.

## Blocked by
06. The trace is derived from Medevio (ADR-004).

## Result (2026-12-13, first pass)
- Pure builder `buildOverview` (`src/lib/overview/`) over a `History` the adapter reads on load
  (`read-history.ts`): cancelled appointments of eligible types from the period's start, every
  appointment in their calendars (cancelled ones too), the requests involved with their threads.
  Tests in `overview.test.ts` (chains, refill, burden, answers, a patient moved twice) and
  `patient-filter.test.ts`; copy in `src/app/overview-display.ts`.
- A row is one cancellation the extension took up: offered after it was freed, or freed by our
  move. A time refilled and freed again is a second row. Refilled = the first appointment booked
  at that time after it was freed; ours when its note carries our mark (the newest mark for a
  patient moved twice), with its creation time as the refill time.
- Pushed-out time needs a chain of at least one move: a slot the front desk refilled counts as
  refilled and pushes nothing out.
- Answers that name no slot go under an offer: a decline and a queue join under the request's last
  offer before them, an opt-out (its tag keeps no time) under the patient's last offer.
- "Poslední krok" shows the extension's last offer, answer or move: a run that changed nothing
  leaves no trace in Medevio, so "last run" is not knowable without storage (ADR-004).
- One period, from `ACTIVE_SINCE` on ("od 13. 12. 2026"); the 7 / 30 / 90-day filters were dropped
  on 2026-12-15 as noise for a clinic that just switched on. The patient search filters the
  rows in the browser; the browser gets formatted strings only, no ids.
- "Zkontrolovat teď" runs the sweep (`runOffers`), behind the clinic cookie. Not pressed in the
  check: it sends real offers.
- Checked live against the test clinic (read only): cycle 3's slot shows Eva's cancellation, five
  offers, Petr's move after 2 h 56 min, Jana's late accept; Petr's old slot waits for an offer.
- Review fixes (2026-12-13): a time freed by a move twice now links each freeing to the move that
  made it (the one closest in time), so a chain counts once (was 90 minutes for 60, in progress
  doubled); an answer goes under the freeing whose offer it answers, not the first row at that
  time; "patients moved earlier" counts patients, not moves.
- Left for the second pass (review): the row does not say where a move freed slot's mover went,
  an open row shows no wave, and the standards nits (shared time helpers, the period computed in
  the page, glossary words for trace, booking, history).
- Known gaps, accepted for the first pass:
  - A patient's cancellation that no candidate fit leaves no trace, so it gets no row and is not
    in the share refilled (ADR-003: the data cannot tell it from the clinic's).
  - A decline answers the link the patient clicked, which the thread does not name; with two open
    offers it lands under the newer one.
  - Same time in two calendars: an offer names no calendar, so a front-desk cancellation at the
    same time elsewhere would get a row with those offers.
  - A chain whose first cancellation is before the period starts at its first link in it.
  - Every load reads the threads of all requests involved; watch the load time at a real clinic.
