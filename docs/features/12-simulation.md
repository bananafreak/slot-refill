# 12 · Simulation

Status: decided (grilled 2026-12-14, Pavel accepted every recommendation); slices 1 and 2 built
(2026-12-14); slice 3, the weeks of operation, after the submission

## What to build
The real extension run against an invented clinic in memory, in two parts that share one engine:
1. **Scenarios.** About twenty short stories of what can happen around a freed slot, each with the
   outcome the spec and the glossary expect. The report says per story what happened, what should
   have, and whether they match: a hunt for mistakes and forgotten cases before the submission.
2. **Weeks of operation.** One invented clinic over eight weeks with random cancellations and
   patients who answer, decline or ignore. The report gives the numbers the product case promises:
   slots filled, time to fill, days gained, messages per filled slot, chain length.

Both are shown on a page in the app and printed by a command.

## Decisions
1. **Level: a fake Medevio, not the planner alone.** The simulation hands the real code (reading
   the snapshot, planning, carrying out the steps, the offer page's choice) an in-memory Medevio
   behind the same client interface. Planner-only would skip the adapter, where a mapping mistake
   hides. ADR-006.
2. **Fake Medevio covers only what the flow calls:** reservations search, available slots,
   requests search and detail, tags, messages read and send, resolve, move by the clinic. Its
   behaviour follows the OpenAPI spec and the facts in the spec's "Further Notes" (overlap refused
   on a move, `NO_RECIPIENT` for a patient without a channel, a message reopens a done request, a
   repeated client message id sends nothing). Anything assumed beyond that is listed in the report
   as an assumption.
3. **Simulated clock.** The schedule's sweep every 15 minutes, a webhook a few seconds after a
   cancellation; a scenario may drop or repeat a webhook. Nothing waits in real time.
4. **The scenarios** (stories in Czech in the report, code in English):
   - a cancellation nobody can take (no later appointment of that type);
   - a type that is never offered; a slot within the 3-hour lead time;
   - nobody answers, or everyone declines: when the next wave goes (05's second pass is not built:
     expected to show as a gap, not a pass);
   - two patients click "Beru" at once: one moves, the other sees the slot taken;
   - "Beru" after the 24-hour link expired; after the desk booked the slot itself;
   - a patient with an open offer cancels or moves their own appointment meanwhile;
   - the chain: a move frees a later slot, which goes on; it never loops;
   - one patient fits two freed slots: one offer, for the nearest;
   - an opted-out patient and a new cancellation; a queued patient and the next freed slot;
   - a late acceptance leads the next queue;
   - a 20-minute type next to a 30-minute one in one calendar;
   - the clinic stops the extension (stop switch) mid-wave;
   - the webhook arrives twice; the webhook never arrives (the known limit: the sweep does not start
     an unknown cancellation; the report says so);
   - a done request gets an offer and is marked done again;
   - a patient without a channel: the offer counts as sent, undelivered.
5. **Expected outcomes come from the spec and the glossary, never from today's behaviour.** A
   mismatch is a finding: a bug (fixed test first, separately, after Pavel sees the list) or a gap
   in the spec (to its ticket). The simulation fixes nothing itself.
6. **Every scenario is also a test,** so `pnpm verify` keeps them; a known gap is marked as such,
   not skipped silently.
7. **Weeks of operation:** one calendar, three eligible types and one never offered, about 200
   invented patients, eight weeks, cancellations and answers drawn from a seeded random generator
   (the same result on every run). The rates (how often patients cancel, accept, decline, ignore,
   how fast they answer) are stated assumptions shown next to the numbers, not Medevio data.
8. **Strategies compared:** today's waves (3, urgent 5) against one variant with larger waves.
   More strategies later, from the product case's roadmap.
9. **The page:** in the app, public and `noindex` (invented data only, nothing of the clinic),
   under the sections' menu. It runs the same code on the server, once per server process, so it
   never drifts from it; the page shows at once and loads the results after (changed 2026-12-14:
   build time first, then the menu made the page per request). Per scenario: the story,
   a timeline (who got which message when, what moved), expected against actual, the verdict.
   Weeks: the numbers and one chart. Linked from the hub (coordinate with ticket 11's session).
10. **The command:** the same report in the terminal.
11. **Slices:** (1) fake Medevio, five core scenarios (no candidate, first Beru wins, chain,
    expired link, opted out) and the command; (2) the remaining scenarios and the page; (3) weeks
    of operation. Slices 1 and 2 before the submission (2026-12-15); slice 3 after it (Pavel,
    2026-12-14).
12. **Live checks** of three scenarios in the test clinic (first Beru wins, chain, expired link)
    are not part of this ticket: each run only with Pavel's go.

## Done when
- [x] The five core scenarios run against the fake Medevio, as tests and from the command.
- [x] All scenarios run; the page shows them with timelines and verdicts.
- [ ] The weeks of operation show their numbers and the two strategies side by side.
- [x] Findings listed for Pavel: bugs and spec gaps, each with its scenario.

## Blocked by
04–08 (the flow it runs).

## Result (2026-12-14, slice 1)
- `src/lib/simulation/`: the fake Medevio (`fake-medevio.ts`, its state and rows) answers every
  call the flow makes, behind the client interface, and refuses any other; the invented clinic
  (`clinic.ts`: one calendar open weekday mornings, "Kontrola" eligible, "Odběr krve" not); the
  world (`world.ts`) with the simulated clock, the webhook 5 s after a patient's change, the sweep
  every 15 minutes and a click as the offer page's action carries it out, the chain's run included.
- The run, the adapter, the planner, the webhook's reading and the offer page's choice are the real
  code. The offer page's click and the chain's run now take the clock as a parameter (default: now).
- Five scenarios, each a test and in `pnpm simulate [id]`: no candidate, two Beru at once, the
  chain, Beru on an expired link, an opted-out patient. All five match the spec; no bug found yet.
- The fake's assumptions beyond OpenAPI and the spec are listed at the end of the report.
- The fake refuses an overlap only for a move with `rejectOverlap: true` (the key's user may book
  over events), so a move without the flag double-books and the race scenario goes red.
- Checked: each scenario's timeline read by hand; two mutations turn a scenario red (the planner
  ignoring an opt-out, the adapter moving without `rejectOverlap`).
- The race passes because the fake settles two simultaneous moves one after the other; whether
  Medevio does is still the spec's open question, listed among the assumptions.
- Observation for Pavel (not a mismatch): a slot a move frees is not sent to a patient who still has
  an open offer (one open offer at a time); it shows on that patient's existing page, unannounced
  (chain scenario, Lucie).

## Result (2026-12-14, slice 2)
- Twenty scenarios in four files by theme (core, freed slots, waves and offers, a patient's own
  change), each a test and in `pnpm simulate [id]`. The world gained the patient's own move in the
  app, the desk booking a time, a lost or repeated webhook, the stop switch and a second eligible
  type of 20 minutes.
- A known mismatch carries its kind: not built (its ticket), bug or spec gap. The test expects it
  as such, so `pnpm verify` stays green and the gap stays visible.
- The page `/simulace`: the findings on top, then every scenario with its story, what the spec
  expects against what happened, the verdict and the timeline; the fake's assumptions at the end.
  It sits under the sections' menu (Pavel, 2026-12-14) and runs nothing itself, so it shows at
  once (dev: 0.05 s): the intro, titles, stories and assumptions. The browser then reads the
  results from `/api/simulation`, one JSON line per scenario as it finishes, grey blocks until
  then. The results run once per server process and are kept: they depend only on the code, and
  a code change reloads them (dev, first run after a change: first result 0.6 s, all 2.8 s). The
  fake's slot search got faster (5 s to 3 s for all twenty).
- The hub has a fourth card, Simulace, public, in its own colour; the cards sit two by two. The
  menu on the other pages lists it too.
- Checked in the browser over a local production build: the hub at desktop width, the page at
  desktop and phone width, a scenario's timeline open. The page under the menu with results
  loading after: in the browser over the dev server. Not checked on Vercel yet.

### Findings (18 match, 2 known gaps after the fix)
Since (2026-12-15): the next wave is built (05) and a scenario was added (13); `pnpm simulate`
reads 21 match, 0 mismatches, 0 known gaps.
- **Bug, fixed** (`dva-terminy-jeden-pacient`): a freed slot a webhook announced while its only
  candidate held an open offer went to nobody and was then lost: the offer page did not show it
  (spec story 35) and the sweep did not take it. Pavel chose (2026-12-14): such a slot goes to the
  best candidate whose link still runs, a second message rather than a lost slot; the pause holds
  (ADR-007, planner test first).
- **Not built** (`nikdo-neodpovi`, `vsichni-odmitnou`): the next wave after an hour or half the
  time to the slot (ticket 05's second pass); a slot whose first wave stays silent or declines is
  never offered further.
- **Observation** (`retez`, matches the spec): a slot freed by a move reaches a patient with an
  open offer only on that offer's page, unannounced.
