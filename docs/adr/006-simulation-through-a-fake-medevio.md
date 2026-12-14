# ADR-006: Simulation through a fake Medevio

Date: 2026-12-14 · Status: accepted

## Decision
The simulation (ticket 12) runs the real run and offer-page code against an in-memory Medevio
behind the same client interface, not the planner alone and not the test clinic.

## Why
- It covers the adapter too (reading the snapshot, carrying out steps, the choice's retries),
  where a mapping mistake would pass every planner test.
- No API calls: free, fast, repeatable, and nothing touches the test clinic.
- The client interface is already injectable; the flow calls fewer than ten endpoints.

## Rejected
- Planner only: simpler, but blind to the adapter.
- The test clinic: real, but slow, rate-limited, destructive and not repeatable; kept for a few
  live checks with Pavel's go.
- The fake drifting from Medevio: mitigated by building it from the OpenAPI spec and the spec's
  verified facts, and listing every assumption in the report.
