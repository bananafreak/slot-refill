# 09 · README and handover to Medevio

Status: README brought up to date for the submission (2026-12-15, ticket 15); the e-mail goes
out with Pavel

## What to build
Czech README for Medevio: what it does, for whom, why this; how to run; known limits. The product
case page (`docs/product-case.html`) served by the app as its own public page (no clinic data,
`noindex`), linked from the README and the e-mail. The e-mail text for the submission.
Repo access and the app's address: Pavel sends both in the submission e-mail on 2026-12-15.
Medevio also gets the secret clinic link (Pavel, 2026-12-13): the overview and the live demo
are behind it; a reset brings the test clinic back after their clicks.

## Done when
- [x] The product case page loads from the deployed app at `/spec`.
- [ ] README and e-mail draft approved by Pavel; submitted by 2026-12-15.

## Blocked by
07, 08.

## Result (2026-12-13)
- README rewritten for Medevio: what, for whom, why; how it works; what is in the app; running
  locally and deploying; known limits, each taken from a ticket's recorded gap.
- The e-mail draft lives in `internal/` (gitignored: it names the recipient).
