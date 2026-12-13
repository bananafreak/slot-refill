# 06 · Patient page and the move

Status: todo

## What to build
The page behind the offer link: live list of slots that fit, Beru / Nechci / Neposílat, the
current appointment with a line that it stays unless the patient picks another. Accept
re-checks and moves (`reschedule-by-clinic`, `rejectOverlap`, `windowId`) with the internal note "přesunuto z termínu …; nabídnuto N, pozdě M"; removes the interest and
"Dřívější termín: nabídka odeslána" tags. Nechci sends a short confirmation message (the trace record, ADR-004). Late accept adds the interest tag
and sends the "jste v pořadí" message.

The link carries the request and the start of the reservation it was made for; once that
reservation has moved, the page shows only "Hotovo" (second tab, forwarded link). With the stop
switch on, Beru answers "Nabídky jsou teď pozastavené, váš termín zůstává." Steps run move first,
then tags, then the confirmation; a run after a lost answer completes only what is missing.
The note opens with `movedFromNote` and the late-accept message carries
`QUEUE_MESSAGE_MARK` (`src/lib/planner/marks.ts`): 04's runs read both back.
A successful move starts the run for the slot it freed right away (a move fires no cancellation
webhook), so the chain does not wait for the sweep.

Second pass, after the first end-to-end move: an expired link offering "Chci být v pořadí", adding an appointment to a tagged
request without one.

## Done when
- [ ] Two accepts of one slot: one moves, the other is queued.
- [ ] Beru from a second tab after a move shows "Hotovo" and moves nothing.
- [ ] The move is visible in the Medevio calendar; the chain's later slot shows up in the next run.

## Blocked by
05.
