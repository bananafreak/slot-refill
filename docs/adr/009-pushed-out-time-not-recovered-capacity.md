# ADR-009: Pushed-out time, not recovered capacity

Date: 2026-12-15 · Status: accepted

## Decision
The overview's first number is how far chains pushed the free time out: days from the cancelled
slot to the last slot the chain freed, averaged over chains. Recovered capacity is dropped.

## Why
- A chain ends on a slot no candidate wants: no move of ours can fill it, only an ordinary booking.
- Recovered capacity therefore read 0 h until the front desk booked that slot, and always 0 h in the
  demo, where nobody books: it looked like a bug.
- The push is what the extension does on its own, and it shows at once: a slot freed for tomorrow
  becomes one weeks ahead, which ordinary booking fills.

## Rejected
- Recovered capacity with a clearer note: still 0 h in the demo and for weeks in a clinic.
- A demo button that books the last slot: more work, and it demonstrates the front desk, not us.
