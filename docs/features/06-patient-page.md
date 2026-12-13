# 06 · Patient page and the move

Status: done (2026-12-13); booking a request without an appointment dropped (Pavel)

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

Second pass, after the first end-to-end move: an expired link offering "Chci být v pořadí", ~~adding an appointment to a tagged
request without one~~ (dropped, Pavel 2026-12-13: such a request gets no offer at all, ADR-002).

## Done when
- [x] Two accepts of one slot: one moves, the other is queued.
- [x] Beru from a second tab after a move shows "Hotovo" and moves nothing.
- [x] The move is visible in the Medevio calendar; the chain's later slot shows up in the next run.

## Blocked by
05.

## Result (2026-12-13, first pass)
- Planner, pure and tested: `viewOffer` (what the page shows, `offer-view.ts`) and `planChoice`
  (`choice.ts`), sharing the offer's state (`offer-state.ts`); tests in `choice.test.ts`. Both
  read the clinic as the sweep sees it, so the page lists every freed slot the request is a
  candidate for with this very appointment, plus offered slots someone took ("Obsazeno").
- Page states, in this order: "Hotovo" (`settled`) once our move took the link's appointment
  (its note says so; covers a second tab and a forwarded link), "Nabídka už neplatí" (`gone`) when
  the appointment was moved or cancelled another way, opted out (the patient, any request),
  declined (our confirmation after this link's offer), expired, open.
- Beru re-plans on a fresh snapshot: the stop switch answers "paused"; a free slot that fits moves
  (`reschedule-by-clinic`, `rejectOverlap`, `windowId`, `shouldSendNotification: true`, note
  `moveNote`: the clinic's note, then "přesunuto z termínu …; nabídnuto N, pozdě M" on its own
  line), then removes the interest and offer-sent tags; a taken slot the patient was offered and
  that would have brought the appointment forward is a late acceptance (interest tag, offer-sent tag off, then `queueText`,
  done again if it was done); anything else is "unavailable" and changes nothing.
- Nechci: offer-sent tag off, then the brief's confirmation (`decline:<sent>` id), done again if
  it was done. Neposílat: opt-out tag on, interest and offer-sent tags off; no message. Both work
  with the stop switch on.
- `runChoice` (`choice-run.ts`, tested with Medevio's answers played back): a failed move is
  planned once more on a fresh read, so the loser of a race (400 `CALENDAR_CAPACITY_EXCEEDED`) is
  queued, a second tab (409 `RESERVATION_ALREADY_CANCELED`) ends on "Hotovo", and a move that went
  through without an answer (a 5xx, a timeout) is found settled and counts as moved. A move that
  went through counts as moved even when a tag step after it fails; the second read plans only the
  missing tags. One retry, then "failed".
- After a move the server action starts the run for the freed slot with `after()` (trigger
  `announced`, the old reservation), so the chain does not wait for the sweep.
- The browser gets formatted times and slot starts only; the action checks the signed link on
  every click, the form carries only the button and a slot start, which the planner checks.
- Late acceptance is per slot, as in the brief ("odkaz mu hned ukáže jiné volné termíny"): Beru on
  a slot someone took queues the patient while the page still shows other free slots; GLOSSARY
  now says so (it read "after every slot it showed was taken").
- Copy changed from the brief: the late message names the slot ("Termín po 14. 12. v 12:30 už je
  obsazený. Jste v pořadí na další uvolněný termín.") so the trace and the note can count late
  accepts per slot (ADR-004 addendum).
- Read against the test clinic (2026-12-13, GET only): Petr's link from 05's live send shows his
  25 Jan appointment and Mon 14 Dec 12:30 with Beru; Ivana's (no appointment) shows no slot,
  and the dry run skips Hana and Ivana as "no-appointment"; a forged token shows "Tento odkaz
  neplatí."
- Live move (2026-12-13, Pavel clicking Beru on Petr's and Jana's links from 05's send, almost at
  once, slot Mon 14 Dec 12:30): Petr moved, shown in the Medevio calendar, note "přesunuto z
  termínu 25. 1. 2027 12:00; nabídnuto 5, pozdě 0", tags gone, Medevio's own message about the
  new time in the thread, request still done. Jana kept 18 Jan, got the interest tag and "Termín
  po 14. 12. v 12:30 už je obsazený. Jste v pořadí …", and was marked done again. Petr's link
  then showed "Hotovo". The next sweep found 25 Jan 12:00 as freed by our move; nobody has a
  later appointment, so the chain ends there with no offer.
- Known gaps, accepted for the first pass:
  - "pozdě M" counts late accepts before the move, so it is 0 unless the slot was taken and freed
    again; late accepts come after the move and do not update the winner's note.
  - A tagged request without an appointment gets no offer at all (Pavel, 2026-12-13; ADR-002):
    offers to it stopped, and a link sent to one before shows no slot.
  - The page reads the whole clinic on every load (the snapshot a run reads), fine at test-clinic
    scale.
  - A fitting slot beyond the run's 10 nearest is neither shown nor accepted ("unavailable").
  - Nechci sends its confirmation with the stop switch on (it is neither an offer nor a move).
  - A late acceptance or decline whose message went out but whose done-again step failed leaves
    the request open (as in 05).

## Result (2026-12-13, second pass)
- An expired link shows "Nabídka vypršela", the current appointment that stays, and "Chci být v
  pořadí": interest tag on, offer-sent tag off, then "Jste v pořadí na další uvolněný termín. Váš
  současný termín zůstává." (`queue:<sent>` id; its time is the place in the queue), done again
  if it was done. Once the request carries the interest tag the page says it is in the queue
  instead. It works with the stop switch on; a link without an appointment shows no button.
- Checked locally (2026-12-13, GET only) with a link signed for Martin's request with a send
  time two days back: the page shows the expired state, 11 Jan and the button.
