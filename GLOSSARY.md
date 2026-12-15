# Slot refill

A clinic extension for Medevio that fills cancelled appointments with patients who can come
earlier. These are the words the clinic, the patient and the code use for the same things.

## Language

**Freed slot**:
An appointment in the near future that the patient cancelled or moved away from, whose time is still free in the calendar.
_Avoid_: free slot, empty slot, cancellation

**Eligible request type**:
A request type the clinic has allowed to be moved earlier, on its settings tab; a follow-up that
must wait does not qualify.
_Avoid_: allowed type, enabled service

**Candidate**:
A patient request that may take a freed slot: it has a later active appointment of the freed
slot's eligible type in the same calendar. A request without an appointment is never one, tagged
or not.
_Avoid_: waitlister, náhradník, čekatel, substitute

**Calendar**:
A schedule the clinic books appointments into: one doctor's, or shared by a nurse or a room. A
freed slot is offered only within its own calendar; a patient never moves to another one.
_Avoid_: doctor (as what slots and candidates match by), schedule

**Interest tag**:
The "Dřívější termín: chce" tag on a request, set by the clinic, by a late acceptance or by
"Chci být v pořadí", which the offer page shows once nothing free is left for the patient or the
link has expired; it puts the request first in the queue.
_Avoid_: waitlist, waitlist tag

**Queue**:
The tagged candidates ordered by when they showed interest; it decides who is offered first, not
who wins.
_Avoid_: waitlist, line, pořadník

**Late acceptance**:
A patient accepting an offered slot after someone else took it; it earns the interest tag, never
a penalty, and the page keeps showing the other slots that still fit.
_Avoid_: missed offer, failed acceptance

**Wave**:
The best-ranked candidates offered at the same time for each freed slot: more when the slot is
close, fewer when there is time for another wave. While the slot stays free, the next wave goes an
hour after the last one, or after half the time then left to the slot if that is sooner.
_Avoid_: batch, round

**Offer**:
A message to one patient showing every freed slot that fits them right now; it binds no one until
the patient accepts one.
_Avoid_: invitation, proposal, nabídka (in code)

**Done request**:
A request the clinic has marked done ("Vyřízeno"); a clinic-booked one is done at once, while its
visit is ahead. Our message reopens it, so the extension marks it done again right after.
_Avoid_: closed, resolved (in UI)

**Offer-sent tag**:
The "Dřívější termín: nabídka odeslána" tag on a request that has been sent an offer, so the
clinic sees the state in Medevio; removed after a move.
_Avoid_: offered tag, pending tag

**Chain**:
The moves one cancellation sets off: each move frees the mover's later slot, which is offered in
turn.
_Avoid_: cascade, domino

**Pushed-out time**:
How far a chain moved the free time: from the cancelled slot, which a move refilled, to the last
slot the chain freed, which only an ordinary booking can fill. Free time further ahead is easier to
book. A slot refilled without any move of ours pushes nothing out.
_Avoid_: recovered capacity, saved appointments

**Move**:
Putting a candidate's later appointment on the freed slot in one step, after the patient accepts.
_Avoid_: reschedule (in UI), přesun (in code), swap

**Opt-out**:
A patient's choice to receive no more offers from the clinic.
_Avoid_: unsubscribe, block

**Pause**:
Seven days without offers for a patient who let the last offer's link expire unanswered; answering
in any way ends it.
_Avoid_: cooldown, penalty, limit

**Clinic link**:
The clinic's secret link to the overview and the live demo; opening it leaves an access cookie
for 30 days and lands on the hub. A new token shuts out every old cookie.
_Avoid_: login, password, admin link

**Stop switch**:
The one switch that halts the extension: no new offers and no moves, and every patient keeps
their appointment. For now an environment variable the administrator sets, not a control on the
clinic's pages.
_Avoid_: pause, kill switch, paused

**Simulation**:
The real extension run against an invented clinic in memory, with a simulated clock: scenarios
with an expected outcome each, and weeks of operation that give the numbers (ticket 12).
_Avoid_: mock run, test mode, dry run (that one reads the real clinic)
