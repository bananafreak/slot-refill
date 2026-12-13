# ADR-004: Build the trace from Medevio data, no database

Date: 2026-12-11 · Status: accepted

## Decision
The overview's trace (cancelled → offered → declined / accepted / queued → next link of the chain)
is derived from Medevio on each load: cancelled reservations, our messages in the request
threads, tags, and an internal reservation note written on every move. A "Nechci" click sends the
patient a short confirmation message, which is also its trace record.

## Why
- Data stays in Medevio; the extension holds no patient data and no infrastructure to run.
- Every step except a decline already leaves a timestamped trace in Medevio.
- The decline confirmation doubles as feedback to the patient that the choice went through.
- The internal note on the moved reservation links the chain without a stored relation.

## Rejected
- **A small event-log database (Neon Postgres):** robust and cheaper to read, but a second place
  for data about patients and more to set up; not needed at test-clinic scale.
- **Leaving declines out of the trace:** the trace would show silence where the patient answered.
