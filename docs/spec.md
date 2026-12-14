# Spec · Slot refill

Status: ready-for-agent. Open points to verify once the API key arrives are listed at the end.
Words follow `GLOSSARY.md`; decisions and what lost live in `docs/adr/`; the build order lives in
`docs/features/`.

## Problem Statement

When a patient cancels, the slot usually stays empty. Filling it means a nurse has to find out
who would like to come earlier, call them and reschedule by hand, which a busy practice does not
have time for. Meanwhile other patients wait weeks for an appointment of the same kind and never
learn that an earlier one opened up. The clinic loses surgery time, and patients come later than
they could have.

## Solution

An extension that runs on its own after a one-time setup. When a patient cancels, it finds
patients with a later appointment of the same eligible request type in the same calendar, plus
patients who asked for an earlier appointment, and sends them an offer. Each offer links to a
page where the patient sees every freed slot that fits them right now and picks one. The first
patient to accept is moved in one step; their later slot is freed in turn, so the chain
continues. The clinic does not tag or confirm anything; nothing moves without the patient's
click. The clinic sees what the extension brought and what happened to each freed slot in an
overview, and can look up a patient who calls the front desk.

## User Stories

Clinic setup

1. As a doctor, I want to choose which request types may be moved earlier, so that follow-ups that must wait are never offered.
2. As a clinic, I want the extension to start only from the day it was switched on, so that patients do not get offers for slots cancelled long ago.
3. As a clinic, I want one stop switch that halts new offers and moves at once, so that I can stop everything the moment something looks wrong.
4. As a clinic, I want the extension to use tags I can see in Medevio, so that the state of each request is visible without a second system.
5. As a clinic, I want the overview to show which clinic the extension runs under, so that I know it is connected to the right account.
6. As a clinic, I want to set quiet hours, so that patients are not messaged at night.

Finding freed slots

7. As a clinic, I want a patient's cancellation, or a patient moving their own appointment, to be noticed within minutes, so that the freed time tomorrow still has a chance to be filled.
8. As a clinic, I want a regular check that keeps going with slots already offered and slots freed by moves, so that next waves and the chain do not depend on one event.
9. ~~As a clinic, I want a "Zkontrolovat teď" button, so that I can run the check on demand.~~ Dropped 2026-12-14: the clinic page only reads; the schedule sweeps.
10. As a clinic, I want only slots in the next 60 days to be offered, so that offers stay relevant.
11. As a clinic, I want slots starting within 3 hours to be skipped, so that nobody is asked to drop everything and come.
12. As a clinic, I want a freed slot to be checked against the live calendar first, so that a slot the front desk already filled is never offered.
13. As a clinic, I want cancellations and changes made by the clinic to be ignored, so that a doctor's absence does not trigger offers.
14. As a clinic, I want a run to handle at most 10 freed slots, nearest first, so that one run stays short and predictable.
15. As a clinic, I want the slot freed by a move to be offered right after the move, so that the chain continues without anyone stepping in.

Choosing candidates

16. As a patient with a later appointment of the same eligible type in the same calendar, I want to be offered an earlier slot, so that I can be seen sooner.
17. As a patient who asked for an earlier appointment, I want to be offered first, so that showing interest is rewarded.
18. As a patient in the queue, I want my place to depend on when I showed interest, so that the order is fair.
19. As a clinic, I want untagged candidates ranked by their latest appointment first, so that each move gains the most time and frees a later slot for the chain; I accept that this favours the furthest appointment, not the longest wait.
20. As a patient who opted out, I want no further offers, so that my choice is respected.
21. As a patient who ignored the last offer, I want a 7-day pause, so that I am not flooded with messages.
22. As a patient, I want any reaction to end my pause, so that answering never counts against me.
23. As a clinic, I want requests with a series of appointments skipped, so that moving one does not break the sequence.
24. As a clinic, I want a request that was done before an offer to be marked done again right after the offer is sent, so that offers do not fill my list of open requests.
25. As a clinic, I want requests from sister clinics, waiting for payment, or in group slots skipped, so that the extension never attempts a move the API refuses.
26. As a patient, I want at most one open offer at a time, so that I do not get several messages for the same morning. Exception (ADR-007): a freed slot nobody else can take goes to the best candidate whose offer is still open, or it would be lost.

Sending offers

27. As a clinic, I want a wave of 5 candidates when the slot starts within 2 days and 3 otherwise, so that urgent slots fill fast and fewer patients end up disappointed.
28. As a clinic, I want both wave sizes and the urgency threshold configurable, so that I can tune them from the late-acceptance numbers.
29. As a clinic, I want the next wave after 1 hour or half the time left to the slot, whichever is sooner, so that a slot does not wait on silence.
30. As a patient, I want the offer to say the nearest slot, my current appointment, that the first to accept gets it, and that declining or missing it keeps my appointment, so that I understand the deal at a glance and do not fear losing my place.
31. As a clinic, I want the offer to say "Na zprávu neodpovídejte, volbu udělejte v odkazu", so that replies do not pile up as unread messages.
32. As a clinic, I want a repeated run never to send the same offer twice, so that a retry is harmless.
33. As a clinic, I want offered requests to carry the "Dřívější termín: nabídka odeslána" tag, so that the state is visible in Medevio.
34. As a patient, I want offers held back during quiet hours and sent in the morning, so that my phone stays silent at night.

The patient's page

35. As a patient, I want the link to show every freed slot that fits me right now, so that I can choose the time that suits me.
36. As a patient, I want to see my current appointment next to the offered slots, with a line that it stays mine unless I pick another, so that I know what I gain and what I risk.
37. As a patient, I want "Beru" to move my appointment immediately, so that I do not wait for a confirmation call.
38. As a patient, I want "Nechci" to keep my appointment, confirm my choice and still allow future offers, so that saying no costs me nothing.
39. As a patient, I want "Neposílat" to stop all further offers, so that I can opt out in one click.
40. As a patient who accepts a slot that was just taken, I want my current appointment kept and a place at the front of the queue, so that being a little late is not a penalty.
41. As a patient who opens the link after 24 hours, or finds every slot already taken, I want a "Chci být v pořadí" button, so that I can still join the queue.
42. As a patient, I want the page to show no name and no health details, so that a forwarded link reveals nothing.
43. As a patient, I want a slot taken by someone else to show as taken, so that I do not click on something I cannot have.
44. As a patient who already accepted, I want the link to show only "Hotovo" from then on, so that a second tab or a forwarded link cannot move me again.
45. As a patient who accepts while the clinic has stopped the extension, I want to read "Nabídky jsou teď pozastavené, váš termín zůstává", so that I know nothing changed.

Moving

46. As a clinic, I want every move to re-check the slot, the reservation and the request first, so that nothing is moved on stale data.
47. As a clinic, I want two simultaneous accepts of one slot to result in one move, so that a slot is never double-booked.
48. As a clinic, I want the moved reservation to carry the note "přesunuto z termínu …; nabídnuto N, pozdě M", so that the calendar explains itself.
49. As a patient, I want Medevio's usual confirmation of the new time, so that I trust the change.
50. ~~As a patient with an interest tag and no appointment, I want an accept to give my request an appointment, so that I can join from the queue too.~~ Dropped (Pavel, 2026-12-13): a request without an appointment gets no offer (ADR-002).
51. As a clinic, I want the interest and "Dřívější termín: nabídka odeslána" tags removed after a move, so that a moved patient is not offered again by mistake.
52. As a clinic, I want a move whose answer got lost to be recognised by the next run, so that the patient is never moved twice and only the missing tags and confirmation are completed.
53. As a clinic, I want a cancellation event and a check that run at the same moment to send each offer once, so that overlapping triggers are harmless.

Clinic overview

54. As a clinic, I want numbers for the period on top: recovered capacity in hours, share of freed slots refilled, average time to refill, patients moved earlier and the days they gained, and the burden on patients (messages per move, late accepts, opt-outs), so that I see what the extension brings and what it asks of patients.
55. As a clinic, I want one row per freed slot with who cancelled, how many were offered, the result and late accepts, so that I see each slot's story at a glance.
56. As a clinic, I want to expand a row into its steps, so that I can follow offers, declines, opt-outs, the move and queue joins.
57. As a front desk nurse, I want to search by patient, so that I can answer a patient who asks why they missed a slot or got no offer.
58. As a clinic, I want the overview to show whether the extension is running or stopped and when it last ran, so that I can trust it is alive.
59. As a clinic, I want the eligible request types listed read-only, so that I can check the setup.
60. As a clinic, I want the overview behind a secret link, so that nobody else sees my clinic's data.

Live demo

61. As a presenter, I want one screen with the calendar, the extension's steps and the offered patients' pages, so that the whole flow is visible at once.
62. As a presenter, I want a button that cancels an invented test patient's appointment, so that I can start the flow live.
63. As a clinic, I want that button to refuse any patient outside the seeded test set, so that a demo can never touch a real appointment.

Product case page

64. As a reviewer at Medevio, I want a public product case page with a click-through simulation, so that I understand the idea before opening the app.

## First cut

One working, safe move from end to end matters more than every story above. The first cut is the
path cancel → candidates → offer → accept → move → the chain's next freed slot → a row in the
overview, with the conflict on accept, the kept appointment, idempotency and the demo's limit to
test data shown live. Everything except the stories below is in it.

After the first end-to-end move: 6 and 34 (quiet hours), 21–22 (pause), 28 (configurable waves),
29 (next wave), 41 (joining the queue from an expired link), 59 (eligible types listed).

## Implementation Decisions

- **Access.** A clinic API key with read and write, kept server-side only (ADR-001). OAuth Signed Launch was rejected: a clinic-menu launch gives only clinic and doctor, and reservation reads are bound to the launch's patient.
- **One deep module: the planner.** A pure function takes a snapshot of the clinic and a trigger and returns the steps to take. The snapshot holds cancelled and future reservations in the window, live free slots, requests with their tags and state, the extension's own messages with their times, the current time and the configuration. The trigger is a sweep, a cancellation event, a patient's own move of their appointment, or a patient's choice (accept a slot, decline, opt out, join the queue). Steps are: send an offer, send a confirmation, mark a request done again, add or remove a tag, move a reservation, add a reservation to a request, or nothing with a reason. All domain rules live here: freed slots, eligibility, candidates, the queue, ranking, skips, waves and their timing, quiet hours, pauses, the stop switch, late acceptance and one offer per patient.
- **Second pure module: the overview builder.** It takes the same snapshot and returns the numbers, one row per freed slot with its steps, and a patient filter. It holds no state of its own.
- **Medevio adapter.** A thin client builds the snapshot from the API and executes the planner's steps in the order given. It contains no decisions. API facts come from the downloaded OpenAPI spec, never from memory.
- **No database** (ADR-004). History is derived from Medevio: cancelled reservations, the extension's messages, tags and reservation notes. A decline leaves a trace as the confirmation message sent to the patient.
- **Candidates by eligible request type**, with the interest tag as a second way in (ADR-002). Appointments up to 6 months ahead in the freed slot's primary calendar, where free slots are searched too; Medevio knows a doctor only through a calendar, which may be shared. A request without an appointment is never a candidate, tagged or not. Candidate search returns each request's reservations, so a series is seen without extra calls; requests awaiting payment are left out by Medevio, and sister-clinic requests are marked.
- **Time of interest.** Medevio does not record when a tag was added. A tagged candidate's place in the queue is the time of our "jste v pořadí" message; for a tag the clinic set by hand, the request's creation time.
- **Ranking.** Tagged candidates first, by when they showed interest; then untagged candidates, latest appointment first. The goal is the most time gained per move and a later slot freed for the chain. It favours the furthest appointment, not the longest wait; the overview's days gained per patient show who benefits.
- **Run per freed slot with a sweep** (ADR-003). Two clinic webhooks are the only way a new freed slot enters: "Zrušení termínu požadavku" (`PatientRequestReservationCanceled`, kept for `reservationCancelledByPatient`) and "Změna termínu požadavku" (`PatientRequestReservationChanged`, kept for `reservationChangedByPatient`: the patient's old time is freed). Changes by the clinic, including our own moves, come as `…ByDoctor` and are ignored. A successful move starts the run for the slot it freed right away. A Vercel Schedule every 15 minutes (the Hobby limit, up to 15 minutes of jitter) keeps going only with slots already offered and slots freed by our moves (the moved reservation carries our note): the reservation data cannot tell a patient's cancellation from the clinic's (both are `MANUAL`), so the sweep never starts an unknown one. The cost: a lost webhook delivery loses that slot. At most 10 freed slots per run, nearest first. Webhook delivery is at least once, which idempotency covers.
- **Idempotency.** Every offer has a deterministic client message id built from the patient and the offer, so a repeated run, or a webhook and a sweep running at once, sends nothing new.
- **Recovery after a partial failure.** The snapshot is the only truth. A move goes first, then the tags, then the confirmation. If a run dies after the move, the next snapshot shows the request's reservation already on the accepted slot, and the planner returns only the missing tag and confirmation steps. A second move of the same reservation is also refused by the API, because the original is already cancelled.
- **Moves** use reschedule-by-clinic with overlap rejection and the slot's window, after re-reading the slot, the reservation and the request.
- **Done requests (interim rule, to revisit).** Whether a request is done plays no part in choosing candidates: a clinic-booked request is done the moment the appointment is booked, while the visit is still ahead. It matters only because the offer is a message in the request, and a message reopens a done request in the clinic's list. So after sending an offer, or any message, to a request that was done before it, the adapter marks it done again. A request the clinic is working on stays open. Open questions: whether the clinic notices the short reopening, and what happens when the patient replies into the thread.
- **Stop switch.** One switch in the configuration. When on, the planner returns no offers and no moves; an accept gets "Nabídky jsou teď pozastavené, váš termín zůstává." A step already sent to Medevio finishes; nothing new starts. The patient pause (7 days without offers) is a different thing and keeps its name.
- **Tags** the clinic creates once: "Dřívější termín: chce", "Dřívější termín: nechce nabídky", "Dřívější termín: nabídka odeslána". The shared prefix keeps them together and readable in Medevio's tag list. The extension reads their ids by name at startup.
- **Patient links** are signed with a server secret, carry the patient's request, the start of the reservation the offer was made for and an expiry of 24 hours, and are the only thing the patient page trusts. Once that reservation has moved, the link shows only "Hotovo"; this covers a second tab and a forwarded link. The page shows no names or health data and never takes the clinic or a patient from URL parameters.
- **Patient copy.** The offer and the page both say that declining or missing the offer keeps the current appointment.
- **Clinic access** is a secret link whose token sets an HTTP-only cookie and redirects to a clean URL.
- **Overview numbers.** Recovered capacity counts each chain once: the cancelled slot's minutes count when every slot the chain freed is refilled. While the chain's last freed slot is still ahead, the chain is in progress. If that slot's start passes empty, the time only moved and counts as nothing. A slot the front desk refilled without any move of ours is refilled, not recovered. Days gained are the sum of old start minus new start over moved patients. Messages per move, late accepts and opt-outs are the burden on patients.
- **Configuration** lives in environment variables on Vercel: eligible request type ids, the stop switch, the switch-on date, quiet hours, minimum lead time, wave sizes and the urgency threshold.
- **Time** is Europe/Prague throughout, including daylight saving changes.
- **Live demo** reuses the planner, the adapter and the patient page; its only additions are a cancel button that the server allows only for the test clinic and the seeded test patients, and a button that books the next appointment to cancel through the seed.
- **Test data** comes from one repeatable seed over a fixed roster of invented patients: it adds only missing patients and the next appointment to cancel, and never restores used appointments or tags, so patients' answers carry over between demo cycles. A clean reset deletes every patient of the test clinic and seeds again: on Pavel's go from the command line, or from the live demo's "Reset" button, which works only on the test clinic.
- **Product case page** is served by the app as a static page with a noindex header.

## Testing Decisions

- A good test feeds a snapshot and a trigger to a pure module and checks what comes out: the planner's steps or the overview's rows. Tests do not reach into helpers, do not mock the module's own parts, and do not touch the network.
- **Planner tests** cover: freed slot detection (window, switch-on date, lead time, still free); eligibility; candidate selection and every skip; queue order by time of interest; ranking of untagged candidates; one offer per patient across several freed slots; wave size by urgency; next-wave timing; quiet hours across midnight and DST changes; pause start and end; the stop switch for offers and for accepts; the "Dřívější termín: nabídka odeslána" tag; a done request offered and marked done again, an open one left open; accept that moves; accept on a taken slot that queues; accept from a link whose reservation has already moved (second tab, forwarded link); decline; opt-out; the chain, where a move's freed slot is offered right after the move; a snapshot after a move whose tags and confirmation are missing; and running the same trigger twice, or a cancellation event and a sweep on the same snapshot, producing nothing new.
- **Overview builder tests** cover: recovered capacity for a chain that ends refilled, one still in progress and one whose last slot passed empty; share refilled and time to refill; patients moved and days gained; messages per move, late accepts and opt-outs; one row per freed slot including slots freed by moves; the steps under a row; and the patient filter.
- Snapshots are built with small helpers that describe a clinic in domain words (a calendar, a request type, a patient with an appointment on a date, a tag, a message at a time), so each test reads as a scenario.
- The Medevio adapter, routes and pages are not unit tested. They are verified end to end against the test clinic through the live demo, with invented patients only.
- There are no tests in the codebase yet; the planner tests set the pattern. Vitest, run by the pre-commit hook and CI.

## Out of Scope

- Settings and the stop switch inside the overview (they stay environment variables for now).
- Interest from Medevio's own patient app or from a question in a request type's form: form answers are readable only one request at a time. On the roadmap.
- Offering slots to other request types of the same length, or gaps that no cancellation freed.
- Patient preferences: only mornings or only afternoons, particular days, a particular doctor.
- A same-day express list; it conflicts with the 3-hour lead time.
- A launch button in the clinic menu, multi-clinic installation through Connect Console, and Medevio's approval.
- Any real patient data, phone numbers or e-mails beyond the one approved test patient.
- Cancelling or deleting on anyone's behalf outside the live demo's test set.
- Ideas for after the first version live in the product case page's roadmap: a dry-run mode, simulating wave strategies over weeks, waves that adapt to patients' reactions, a cancellation analysis, a small store of the extension's own operations, and staff sign-in through Medevio.

## Further Notes

Answered against the test clinic and the OpenAPI spec (2026-12-13):

- A repeated client message id returns the first call's messages with 200 and sends nothing; at most 60 sends a minute per clinic.
- Only the webhooks tell a patient's cancellation or move from the clinic's (`changeType`); the reservation data says `MANUAL` for both. The live demo's cancel on a patient's behalf fires the same webhook as the app.
- A move by the clinic notifies the patient when asked to; its note replaces the reservation's note, so ours is appended to the existing one.
- The request type sets the slot length, so one type means one length; the slot's `windowId` carries the block's room and staff.
- One run may take up to 300 seconds on Vercel.
- Medevio delivers a message to the patient's account: its app, else its phone or e-mail. The
  e-mail on the patient record is not used. With no channel it still stores the message in the
  thread and answers 400 `NO_RECIPIENT`, and a done request stays done (2026-12-13, test clinic).
  The run counts such an offer as sent, undelivered: it takes a place in the wave, since Medevio
  shows no delivery afterwards.
- A request whose appointment the clinic booked itself (by phone, at the desk) is done right away,
  while its appointment is still ahead. A message reopens a done request in the clinic's list.
  Interim rule (Pavel, 2026-12-13): ignore the state when choosing candidates and mark the request
  done again after our message; see "Done requests" above. To revisit after the first test.

Still open; each answer may change a decision above and goes into the matching ticket or ADR:

- What do the two webhooks carry, and which header holds the HMAC signature?
- Does the cancellation reason text tell a patient's cancellation from the clinic's after all? If so, the sweep may start unknown cancellations again.
- Can a request of a type that requires a reservation exist without one (the tagged patient with no appointment)?
- Does the clinic get a notification when the extension moves a reservation through the API?
- Does overlap rejection reliably refuse the second of two different patients moved into one slot at the same moment?

To raise on the call, not answerable without clinic data: how many fitting cancellations a
practice has, how many the front desk already fills by hand, and whether there are enough
candidates for them; how many patients have neither the app nor a phone; and whether a message
followed by marking the request done again leaves any trace for the clinic (the test clinic's
patients have no channel, so their messages never reopen a request).
