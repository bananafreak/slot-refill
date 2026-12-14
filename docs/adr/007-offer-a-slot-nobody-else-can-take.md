# ADR-007: A slot nobody else can take goes to a patient with an open offer

Date: 2026-12-14 · Status: accepted

## Decision
When every candidate for a freed slot that was never offered is held by an offer whose 24-hour
link still runs, the best of them gets an offer for this slot too. The 7-day pause still holds.

## Why
- Without a database (ADR-004) the offer is the only trace that a webhook announced the slot.
  A slot announced while its only candidate held an open offer got no offer, so no later run and
  no offer page ever saw it again, and it was lost (simulation, `dva-terminy-jeden-pacient`).
- A second message to one patient costs less than a slot nobody gets.
- It touches one rule in the planner; no new tag, no setup for the clinic.

## Rejected
- A fourth tag on the cancelling patient's request ("uvolněno"), read by the sweep as announced:
  the clinic must create it, and a later cancellation of the same request by the clinic would be
  taken for the patient's.
- Leaving it as a known limit next to the lost webhook (ADR-003): it happens exactly when the
  slot fits only patients who were just offered another, the ones most likely to want it.
- Lifting the pause too: story 21 keeps a patient who ignored the last offer free of messages.
