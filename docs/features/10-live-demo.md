# 10 · Live demo

Status: done for the submission (2026-12-15); three cycles without a reset not run

## What to build
A demo page in the app that shows the real flow in the same three panes as the simulation on the
product case page, fed by the test clinic instead of invented state:
- the clinic calendar for the eligible request types (reservations search);
- the run's steps, taken from the trace the overview already builds (07);
- the offered patients, each with their real offer page (06) to click Beru / Nechci / Neposílat.

"Zrušit" at any test patient's appointment in the calendar cancels it on the patient's behalf to
start the flow; "Reset" brings the test clinic back to its seeded start.

## Rules
- Behind the secret clinic link, like the overview. `noindex`.
- Cancelling works only for invented patients in the test clinic: the server checks the clinic
  slug against the configured test clinic and the patient against the seeded test patients
  (02). A click on "Zrušit" or "Reset" is the go for that run (CLAUDE.md rule 5); the reset runs
  only against the test API and the test clinic.
- No logic of its own: every action goes through the same code as the real flow.
- The seed books each cycle's appointment to cancel on a slot that is not on offer: it skips
  slots freed by a cancellation still in play. Otherwise the next cycle takes the slot the last
  one still offers (it happened in 02's cycle 3), and Beru ends in "no longer free" instead of a
  move. Demo-only: the real flow already re-checks the slot before a move.

## Done when
- [x] Cancel → offers → Beru → move → chain shows on one screen against the test clinic
      (production, ticket 15 step 0).
- [x] The cancel button refuses any patient outside the seeded test set (`guard.test.ts`).
- [ ] Three cycles without a reset (02): answers carry over, so an opted-out patient gets no
      later offer and a late acceptance leads the next cycle's queue.

## Later
- Choose whose appointment to cancel in a cycle, not always the seeded one who cancels (02).

## Blocked by
06, 07, 08.

## Result (2026-12-13, first pass)
- `/demo`, behind the clinic cookie, `noindex`; the overview links to it. Three panes from one read
  (`readDemo`): the overview's history of the last day (a cycle lives as long as its links), the
  eligible types' appointments for the next 60 days, and the appointment the button would cancel.
  The pure `buildDemo` (`src/lib/demo/demo.ts`, tests in `demo.test.ts`) builds the calendar
  (appointments, the patient our move brought, freed times still free and how many were offered),
  the overview's rows for the steps, and the offer links still valid (newest offer per request,
  under 24 h), each opened in an iframe as the patient sees it.
- "Pacient zruší termín" cancels the seeded patient's next appointment (`src/lib/seed/cancel.ts`,
  shared with `pnpm seed:cancel`). Medevio's webhook then starts the run on the deployed app, as
  for a real patient. The server picks the appointment; nothing comes from the browser.
- The guard (`src/lib/demo/guard.ts`, tests in `guard.test.ts`): only `api.medevio.dev`, only when
  `MEDEVIO_CLINIC_SLUG` is the test clinic (`TEST_CLINIC_SLUG` in the roster, next to its request
  types; no variable to set), and a cancel
  only for a patient among the seeded ones found by external id.
- "Připravit další kolo" books the next appointment to cancel through the seed's plan
  (`bookNextToCancel`): only the cancelling patient's step, nothing imported. The seed now skips
  free slots at the time of any cancelled appointment ahead (`freedInPlay`, test in
  `plan.test.ts`), so it never takes a time still on offer.
- "Zkontrolovat teď" is the overview's sweep. The page reads the clinic again every 6 s while the
  tab is visible (no "Obnovit"); after a cancel every 2 s until the steps or offers change, at
  most 30 s, with a wave of three hopping patients in the steps pane. A freed time still free
  breathes in the calendar. Both stop under reduced motion.
- Checked locally (`next start`, read only, a throwaway access token): the page shows the test
  clinic's state: 15 Dec 9:30 freed and offered to five, 25 Jan freed by Petr's move and waiting,
  the rows with their steps, eight offer pages (Lucie's says "Nabídka už neplatí" after her own
  change of time). Without the cookie it says the page is private. No button pressed.

- Review fixes (2026-12-13): the page itself, not only its buttons, runs only over the test
  clinic (it opens patients' offer links), and the overview links to it only there; the cancel
  checks the patient the API says owns the appointment; the seed skips any free slot overlapping a
  cancelled time ahead, not only one starting with it; the appointment to cancel is booked no
  sooner than `MIN_LEAD_HOURS`, so the cancel finds it; a demo cycle plans only that appointment
  (`cycleOnly`), so a roster gap elsewhere cannot block it. Checked locally: the test clinic's slug
  opens the page and the link, another slug shows "Živá ukázka běží jen nad testovací klinikou"
  and no link.

- Second round (2026-12-13, Pavel's go): a patient page once opened stays loaded (going back is
  instant) and reloads in the background when the demo changes; each offered patient shows where
  the offer stands (waiting, Beru and moved, appointment changed, in the queue, Nechci,
  Neposílat), the ones still to answer first; any seeded patient's appointment in the calendar has
  "Zrušit" (the server finds the appointment by its time and checks its patient is seeded; no id
  reaches the browser); "Chci být v pořadí" shows on a valid link too once nothing free is left
  (glossary, spec story 41); the roster has 20 patients: five more candidates (later7–11) and
  five appointments soon after Eva's (soon1–5). The seed now keeps one patient per time across
  request types: the reset's first run booked Karel's follow-up on soon1's time and Medevio
  refused it (`CALENDAR_CAPACITY_EXCEEDED`); fixed with a test, Karel added by `pnpm seed --write`.
- Review of the auto-refresh: a failed read ended the polling (now it retries every 20 s); the
  wait after a cancel took its baseline after the action and ended on unrelated changes (now it
  takes the newest offer before the click and waits for a newer one); "Zkontrolovat teď" stays
  usable while waiting, and a wait that runs out says so; polling stops after 5 idle minutes and
  wakes on any use of the page. Timing is pure and tested (`lib/demo/live.ts`).
- Third round (2026-12-13, Pavel's go): the header's "Pacient zruší termín", its "Ke zrušení"
  line, "Připravit další kolo" and "Zkontrolovat teď" are gone; any appointment's "Zrušit" covers
  the first two, and "Reset" (asks once more, pauses the live reads while it runs) replaces the
  next-cycle booking, so the seed's cycle-only path is gone too. The reset is shared with
  `pnpm seed:reset` (`src/lib/seed/reset-clinic.ts`). No seeded patient has an e-mail any more
  (2026-12-14): the patient pane shows each offer, and the reset needs no setting. The sweep is no fallback
  for a lost cancel webhook (it never starts an unknown freed slot, ADR-003), so a wait that runs
  out says the offers did not come, without a button.
- Patient pages (2026-12-14): every offer's page loads at once in a hidden iframe, so a switch
  is instant even to a patient not opened yet; after an answer only that patient's page and the
  pages still to answer reload, in the background (`pagesToReload`, tests in `live.test.ts`).
- Fourth round (2026-12-14, Pavel's go): Reset's arrow turns back while it runs and the panes rest
  dimmed, no text; no notice after it; it is off while nothing is cancelled ahead (every change
  in the demo starts with a cancel, a move too). The calendar shows each appointment's request
  type; above the patient's page the demo shows the type and their appointment now, which is why
  they got the offer (not on the patient page: a real clinic's type may reveal health data). The
  steps pane is a table: the time and who freed it, how many got it, the result; steps on click.
  The offer page is redesigned: the appointment now in a panel, free times as cards with one
  strong "Beru", taken ones in a line, "Nechci" and "Neposílat" as quiet links, end states as an
  icon and a heading. Pavel's run showed Jana's open page without a newly freed time: the pages
  still to answer now reload after a new wave too.
- No timed reading (2026-12-14, Pavel's go): the page re-rendered every 6 s while used. It now
  reads the clinic only after a cancel (every 2 s until the offers come, at most 30 s) and after
  a patient answers on a page in the right pane, which tells the demo by a same-origin message;
  then it reads at once and every 2 s for 20 s, for the wave the move may send, and stops
  quietly. A failed read still retries every 20 s. Answers from outside the demo show on reload.
  Checked locally in headless Chromium: no reads in 15 s idle; after the message, reads at 0, 2,
  … 20 s, then none.
- Request types (2026-12-14, Pavel's go): the seed spreads the patients over three eligible types
  and one never offered (ticket 02). The calendar shows every type; one never offered carries a
  lock and "nelze nabídnout", and once cancelled stays as a free time nobody is offered. "Zrušit"
  works on it too, without waiting for offers.
- Reset (2026-12-13, Pavel's go): deleted the 10 patients, seeded the 20; Eva's appointment to
  cancel is Tue 15 Dec 9:00.

## Next
Superseded (2026-12-15): the buttons below are gone (third round); Zrušit and Reset replace them.
1. On the deployed `/demo`: Připravit další kolo → Pacient zruší termín → Obnovit → Beru on one
   page → Obnovit; three cycles without a reset. Each cancel is Pavel's go for that run.

## Result (2026-12-14, offer pages one at a time)
- The right pane loaded every offered patient's page at once (six, each reading the whole clinic),
  so a move away from the demo waited for them: the clinic's numbers took 2.9 s instead of 0.5 s
  locally. The shown page now loads first, the rest one at a time in the background; a patient the
  clinic opens loads at once. Locally: the clinic's numbers after leaving 0.9 s, all six pages
  4.2 s instead of 3.1 s, an unloaded patient shown 0.7 s after the click.
