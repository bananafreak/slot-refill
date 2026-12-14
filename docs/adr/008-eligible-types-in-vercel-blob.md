# ADR-008: The clinic's eligible request types live in one Vercel Blob file

Date: 2026-12-14 · Status: accepted

## Decision
The clinic's choice of eligible request types is one small file in Vercel Blob, written from the
settings tab and read by every run, the offer page, the overview, the hub, the demo and the seed.
While the file does not exist, `ELIGIBLE_REQUEST_TYPE_IDS` applies; the demo's Reset deletes it.

## Why
- The run starts from Medevio's webhook and the schedule's sweep: no browser, so the choice must
  live on the server.
- One file with type ids holds no patient data; ADR-004's rule (patient data stays in Medevio)
  still holds.
- Fastest server-side store to set up: Pavel creates the store once, nothing else to provision.

## Rejected
- **A cookie:** only the browser that set it would see the choice; the webhook's run would still
  offer a switched-off type and never a switched-on one.
- **Vercel Global Config (ticket 11's plan):** fast reads, but writing needs a separate Vercel
  API token; more setup for a deadline.
- **A database:** more to provision for one list of ids.
- **Keeping the environment variable:** every change needs an administrator and a redeploy.
