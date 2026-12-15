# 13 · The clinic picks its eligible request types

Status: steps 1–3 built (2026-12-14), the seed's patients for the two new types and the switch
seen in production 2026-12-15; step 4 in README only (2026-12-15). Takes over step 3 of
ticket 11.

## What to build
A switch per request type on the clinic's settings tab, saved by the clinic itself instead of an
administrator changing `ELIGIBLE_REQUEST_TYPE_IDS`. Every run, the offer page, the overview, the
hub, the demo and the seed read the saved choice.

## Rules
- Only a holder of the clinic link may change it.
- Stored as one small file in Vercel Blob (ADR-008); `ELIGIBLE_REQUEST_TYPE_IDS` applies while
  nothing is saved. Pavel creates the Blob store in the Vercel project once.
- The list shows only types with a calendar; over the test clinic, exactly the demo's five:
  Objednání vyšetření, Pracovně-lékařská prohlídka, Posudek o zdravotní způsobilosti k řízení
  vozidla (seeded today), Zdravotní obtíže, Potvrzení pro potřeby školy/školky (new). The
  follow-up type (Objednání na odběr) is never listed.
- On Vercel `ELIGIBLE_REQUEST_TYPE_IDS` holds all five, so the demo starts with everything on.
- A switched-off type gets no new offer from that moment; an offer already sent is honoured until
  its link expires. In the demo calendar its appointments get the lock.
- One line under the list: when the choice last changed. Not who: the clinic link is shared.
- The demo's Reset deletes the saved choice, so the environment variable applies again.
- The seed's check allows a switched-off seeded type (the demo shows the lock); the follow-up type
  must still not be eligible.

## The five types in the demo
- The seed adds invented patients for the two new types: one whose appointment is cancelled, two
  or three with a later appointment who would come earlier.
- The simulation and the product case page run on an invented clinic and do not change.

## Known limitation, said out loud
A freed slot goes only to patients of the same request type (ADR-002). The demo says so in one
line, and README's "Známá omezení" lists it. Groups of interchangeable types are a later ticket:
they need a rule for visits of different length (30 min into a 20 min slot overlaps the next one).

## Done when
- [x] The tab lists the types with their switches; a change is saved and every reader uses it
      (saving against the real store still to be seen on Vercel).
- [x] Without a saved choice the environment variable applies; Reset brings it back (fixed in
      ticket 15 with a test; a production Reset still to be seen).
- [x] The demo shows all five types with seeded appointments; switching one off shows its lock
      and a cancel of its appointment sends no offer (seen in production 2026-12-15).
- [ ] The demo and README state the same-type limitation; README's line on settings as Vercel
      variables is updated. (README done 2026-12-15; the settings tab's intro says it, the demo
      does not.)

## Order
1. Storage: read and save the choice, the environment variable as fallback; every reader uses it.
2. Switches on the settings tab, the list rules above, the line with the last change.
3. Seed: the two new types and their patients, the relaxed check, Reset clears the choice.
4. Demo line and README.

## Result (2026-12-14, step 1)
- The saved choice is one private file per clinic in Vercel Blob (`eligible-types/<slug>.json`:
  type ids and when they changed), read past the CDN so a switch holds for the next run. A file
  it cannot read stops the run rather than fall back; saving no type at all is refused (that is
  the stop switch). Without a store nothing is saved and the variable applies.
- Every reader takes the run configuration with the saved choice: webhook and sweep runs, the
  offer page and its answers, the overview, settings, hub, demo, dry run, `pnpm offers` and the
  seed's check.
- Checked: tests for reading back, refusing and the fallback; `pnpm verify`; `pnpm dry-run`
  against the test clinic without a store reads the variable as before. Not checked against a
  real store: none exists yet.
- For step 2: the offer page and its answers read the current choice, so switching a type off
  would end its open offers at once. Honouring them until they expire (rule above) needs the
  offer page to keep the patient's own type.

## Result (2026-12-14, step 2)
- Nastavení lists the types with a live calendar by name, over the test clinic only the demo's
  five, each with a switch, saved together by "Uložit". The server reads the list again and
  changes only the listed types; an eligible type it does not list stays as it is. Saving with
  every switch off is refused (the stop switch does that). One line under the list: when the
  clinic last changed it, or that the default applies.
- An open offer is honoured after its type is switched off: the offer page and its answers count
  the link's own request type as eligible; the run for a slot a move frees, and every other run,
  follow the clinic's choice. New simulation scenario `typ-vypnuty-behem-nabidky` (failed first:
  Petr's "Beru" ended as unavailable).
- Checked: `pnpm verify` (239 tests); in the browser over a local production build with a
  throwaway token and the store switched off, desktop and phone: five types, three on, a switch
  and "Uložit" give "Nepovedlo se uložit." and keep the switch. A save into the real store not
  checked: it is the deployed app's live choice.

## Result (2026-12-15, step 3: the seed's patients)
- Six invented patients for the two new types, both in the shared calendar: per type two later
  candidates (three days after weeks one to four) and one appointment to cancel. They wait in the
  calendar while their type is off and become candidates once the clinic switches it on.
- The seed's check requires both types in the shared calendar, not eligible.
- Checked: plan test first (failed: no step for the new roles), `pnpm verify`; `pnpm seed --write`
  over the test clinic added the six (28/28; Daniel and Lenka 28 Dec and 11 Jan, Simona and Adam
  4 and 18 Jan, Roman 17 Dec, Veronika 21 Dec) and Eva's next appointment to cancel; a second
  `pnpm seed` creates nothing.

## Result (2026-12-15, regression check and production)
- Checked after the switches: `pnpm verify` (264 tests), `pnpm simulate` 21/21, `pnpm dry-run`
  and the read-only seed against the test clinic; a local production build with three of five
  types on (no store): Nastavení, Přehled, hub and demo agree on the three, follow-up appointments
  keep their lock, pages behind the clinic link refuse a visitor without it.
- The six patients of the two new types were missing (seed 22/28): the last production Reset ran
  on a deployment without them. `pnpm seed --write` added them back (28/28). A Reset adds them
  only on a deployment with this ticket's seed.
- In production Pavel switched a new type off: its appointments showed the lock and a cancel sent
  no offer.

## Blocked by
11 (hub and clinic tabs). Step 1 needs the Blob store on Vercel.
