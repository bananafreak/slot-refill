# ADR-004: Build the trace from Medevio data, no database

Date: 2026-12-11 · Status: accepted

## Decision
The overview's trace (cancelled → offered → declined / accepted / queued → next link of the chain)
is derived from Medevio on each load: cancelled reservations, our messages in the request
threads, tags, and an internal reservation note written on every move. A "Nechci" click sends the
patient a short confirmation message, which is also its trace record.

An offer is found again by its text (2026-12-13): Medevio does not return our `clientMessageId`
when a thread is read, so a run counts a patient as offered a slot when the thread holds our
offer (STAFF, sent through the API) naming that slot's day and time, sent before it and within the
window. A slot at the same time in another calendar counts as the same offer.

A patient's answer is found the same way (2026-12-13, ticket 06): "Nechci" leaves our confirmation
and a late "Beru" our "jste v pořadí" message, both after the offer the link was sent with. The
late message names the slot ("Termín … už je obsazený. Jste v pořadí …"), so late accepts count per
slot; the note on a moved reservation counts the patients offered and the late accepts so far.

The overview reads it back (2026-12-13, ticket 07): each cancellation the extension took up is a
row; the first appointment booked at that time after it is the refill, ours when its note carries
our mark, and its creation time is when the slot was refilled. Medevio keeps no time for a tag, so
an opt-out sits under the patient's last offer without one; and no run leaves a trace by itself, so
the overview shows the extension's last step, not its last run.

## Why
- Data stays in Medevio; the extension holds no patient data and no infrastructure to run.
- Every step except a decline already leaves a timestamped trace in Medevio.
- The decline confirmation doubles as feedback to the patient that the choice went through.
- The internal note on the moved reservation links the chain without a stored relation.

## Rejected
- **A small event-log database (Neon Postgres):** robust and cheaper to read, but a second place
  for data about patients and more to set up; not needed at test-clinic scale.
- **A slot id hidden in the offer text:** exact, but a code in a patient's text message; the day
  and time the patient reads are enough at one calendar per type and time.
- **Leaving declines out of the trace:** the trace would show silence where the patient answered.
