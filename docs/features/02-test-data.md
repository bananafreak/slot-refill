# 02 · Test data

Status: in progress (seeded; the cancel waits for Pavel's go)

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

## Result (2026-12-13)
`pnpm seed` prints what is missing, `pnpm seed --write` creates it; a second run creates nothing.
It compares what the seeded patients already have (found by external id under
`slot-refill-seed`) with the available slots, so after a demo it rebooks only the cancelled
appointment and any candidate who moved before it. The appointment to cancel counts as in place
while it starts beyond `MIN_LEAD_HOURS`, the same rule `seed:cancel` picks it by; a new one is
booked a day ahead. Runs only against `api.medevio.dev`.

Seeded in the shared calendar, all requests created without notifications:
- Eva Pokusná: eligible appointment a day ahead, the one to cancel.
- Lucie Ukázková, Tomáš Smyšlený, Petr Vzorový: eligible appointments one, two and three weeks
  later. Petr carries Pavel's e-mail (`SEED_CONTACT_EMAIL`, not in the repo).
- Hana Zájemná: eligible request with the interest tag and no appointment.
- Karel Odběrový: "Objednání na odběr" (not eligible) on its first slot after the freed slot.

`pnpm seed:cancel` shows the appointment it would cancel; `pnpm seed:cancel --go` cancels it on
the patient's behalf and prints the reason the API returns.

Answered: a request of a type that requires a reservation can exist without one (the API
created Hana's request of "Objednání vyšetření", `requiresReservation: true` per
`pnpm clinic-context`, with no `timeSlotInput`). Open: the reason text after each cancel, and
the trace of marking a request done again after a message; both need writes with Pavel's go.
