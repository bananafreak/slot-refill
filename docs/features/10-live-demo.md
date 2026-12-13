# 10 · Live demo

Status: todo

## What to build
A demo page in the app that shows the real flow in the same three panes as the simulation on the
product case page, fed by the test clinic instead of invented state:
- the clinic calendar for the eligible request types (reservations search);
- the run's steps, taken from the trace the overview already builds (07);
- the offered patients, each with their real offer page (06) to click Beru / Nechci / Neposílat.

A "Pacient zruší termín" button cancels a reservation on the patient's behalf to start the flow,
and "Zkontrolovat teď" runs the sweep (08).

## Rules
- Behind the secret clinic link, like the overview. `noindex`.
- Cancelling works only for invented patients in the test clinic: the server checks the clinic
  slug against the configured test clinic and the patient against the seeded test patients
  (02). Pavel's click on the button is his go for that run (CLAUDE.md rule 5).
- No logic of its own: every action goes through the same code as the real flow.

## Done when
- [ ] Cancel → offers → Beru → move → chain shows on one screen against the test clinic.
- [ ] The cancel button refuses any patient outside the seeded test set.
- [ ] Three cycles without a reset (02): answers carry over, so an opted-out patient gets no
      later offer and a late acceptance leads the next cycle's queue.

## To decide
- The next cycle's seed books the appointment to cancel on the first slot a day ahead, which can
  be the slot the last cycle freed while it is still offered (it happened in 02's cycle 3).
  Either start a cycle only after the last freed slot is refilled or past, or have the seed skip
  slots freed by a cancellation still in play.

## Later
- Choose whose appointment to cancel in a cycle, not always the seeded one who cancels (02).

## Blocked by
06, 07, 08.
