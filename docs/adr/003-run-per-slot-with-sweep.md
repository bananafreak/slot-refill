# ADR-003: One run handles one freed slot; webhook for speed, sweep for safety

Date: 2026-12-11 · Status: accepted

## Decision
The core processes one freed slot. The `PatientRequestReservationCanceled` webhook (the clinic's
"Zrušení termínu požadavku", available in the test clinic) calls it for that slot, and a successful
move calls it for the slot the move freed. A Vercel Schedule every 15 minutes and a
"Zkontrolovat teď" button call it for every cancelled, still-free slot in the next 60 days.

## Why
- A webhook alone loses events while we are down, and its payload and retries are undocumented.
- Our own move fires `PatientRequestReservationChanged`, not `...Canceled`, so the accept starts
  the run for the freed later slot itself; waiting for the sweep could take half an hour.
- Next waves after an hour need something that wakes up on its own.
- Offers are idempotent (`clientMessageId` per offer), so processing a slot twice sends nothing.
- 60 days, not 14: a moved patient's old slot is often weeks away and must stay in reach.

## Rejected
- **Webhook only:** misses the chain, the next waves and any lost delivery.
- **An external scheduler every few minutes:** another service and secret to run; Vercel
  Schedules on Hobby (every 15 minutes, up to 15 minutes of jitter) is enough once the webhook
  and the accept carry the fast paths.
- **A doctor's click to send offers:** ongoing work for the clinic.
