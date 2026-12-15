# ADR-002: Find candidates by eligible request type, with an optional interest tag

Date: 2026-12-11 · Status: accepted

## Decision
A candidate is a request with a later active appointment of the freed slot's eligible request
type in the same calendar (a tagged request without an appointment was a candidate until
2026-12-13, see below). The clinic chooses eligible types once; the
tag is set by the clinic or automatically on a late acceptance. Tagged candidates form a queue by
time of interest (our "jste v pořadí" message, else the request's creation, since Medevio keeps
no time for a tag) and go first; the rest follow, latest appointment first.

"The same calendar" is the freed slot's primary calendar (`calendarId`); additional calendars
play no part, and free slots are searched in that calendar only. A tagged request with an
appointment in another calendar is not a candidate; one without an appointment fits any calendar
its request type allows (2026-12-13).

The time of interest is our first "jste v pořadí" message on the request (2026-12-13), so a
second late acceptance keeps the patient's place.

A tagged request without an appointment is skipped ("no-appointment"), not offered a slot it
cannot take; booking one from the offer link is dropped (Pavel, 2026-12-13). The tag puts a
request with an appointment first in the queue.

## Why
- The clinic does nothing per patient: no tagging, no confirming. Only the patient decides.
- Eligibility per request type keeps follow-ups that must wait (a 3-month check) out entirely.
- The tag lets a patient who missed an offer, or the clinic, ask for the front of the queue.
- A late acceptance earns a place in the queue instead of a penalty.
- Latest-first among the rest gives the biggest gain and frees a later slot for the chain.
- Medevio has no doctor on a request or an appointment, only the calendar, and a calendar may be
  shared with no owner (`userId` null), as in the test clinic. Matching by calendar is the same
  as matching by doctor where each doctor has a calendar, and sensible for a nurse or a room.

## Rejected
- **The calendar's owner (`userId`) as the doctor:** a shared calendar has none, so every
  candidate in it would drop out or match by accident; and one doctor's two calendars (surgery,
  ultrasound) would trade patients.
- **The tag overrides the calendar:** a move would hand a tagged patient to another doctor.
- **Tag only, set by a nurse:** ongoing work for the clinic on every patient.
- **Every patient with a later appointment, any type:** would move follow-ups that must not come
  earlier; the patient often cannot judge that.
- **Tagged patients only (opt-in):** no unsolicited message, but a small pool that fills slots
  slowly until patients start ticking the box; kept as a later per-clinic switch. "Neposílat"
  protects those who do not want offers.
- **The latest "jste v pořadí" message as the time of interest:** a patient who late-accepts
  twice would drop to the back of the queue, which punishes interest.
- **Open requests without an appointment as candidates:** often exactly the patient who just
  cancelled; interest cannot be read from the data.
- **Tagged requests without an appointment, booked from the offer link** (2026-12-13): dropped
  by Pavel; the extension moves appointments earlier, and such a request has none to move.
