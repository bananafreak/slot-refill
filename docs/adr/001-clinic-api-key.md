# ADR-001: Connect with a clinic API key, not Signed Launch

Date: 2026-12-11 · Status: accepted

## Decision
The extension calls the Medevio API with a clinic API key (Read and Write) held in a server
environment variable. It does not use OAuth 2.0 Signed Launch.

## Why
- The extension works across the whole clinic: every cancelled appointment and every candidate.
- A Signed Launch from the clinic menu carries only the clinic and the doctor; reservation and
  slot reads are bound to the launch's patient (`reservation.list_for_patient`, `calendar.read`).
- Signed Launch has no work outside a click yet; ours runs on a cancellation, with no one present.
- The guide lists API keys as the supported way for work outside a click.

## Rejected
- **Signed Launch (OAuth 2.0, token exchange):** patient-scoped, so it cannot find freed slots or
  candidates across the clinic.
- **A button in Medevio via Connect Console, with Signed Launch for staff sign-in:** needs a
  manifest, a key pair and Medevio's approval for Testing, which may not come before the deadline.
  Dropped for this version (2026-12-13); on the roadmap.
