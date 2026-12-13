# 02 · Test data

Status: todo

## What to build
A repeatable seed script: invented patients without contacts (one with Pavel's e-mail, approved),
requests of an eligible type with appointments spread over the next weeks, one tagged request
without an appointment, one request of a non-eligible type (a follow-up).

All in the one shared calendar: the API can only search calendars, not create them, so the
calendar filter is shown by unit tests (04), not by the seed.

## Done when
- [ ] A patient cancellation (`.../cancel`, Pavel's go per run) leaves a freed slot.
- [ ] At least three candidates fit it; one tagged; the follow-up is not a candidate.
- [ ] Noted: does the cancellation reason text differ between a patient's and the clinic's cancel?
      Can a request of a type that requires a reservation exist without one? Does marking a
      request done again right after a message leave any trace for the clinic?

## Blocked by
01.
