# 02 · Test data

Status: done (2026-12-13)

## What to build
Test data that carries at least three demo cycles over the same invented patients without a
reset, and a clean reset for when it should start over. A cycle is: the seed books the next
appointment to cancel, Pavel gives his go, it is cancelled on the patient's behalf, the extension
offers the freed slot. ("Cycle" in code: the glossary keeps "round" away from waves, and "run" is
the extension's.)

**One seed command, repeatable, two rules:**
- A roster patient missing from the clinic is imported with their request. An existing patient is
  left alone; they get their request only if they have no request of its type at all (a seed cut
  short). Used appointments, moves and tags are never restored.
- The patient who cancels gets a new appointment a day ahead when she has none beyond the lead
  time (`MIN_LEAD_HOURS`). That is the whole "next cycle".

So the state between cycles lives in Medevio: whoever opted out gets nothing more, a late
acceptance carries the interest tag into the next cycle's queue, a moved patient is no longer a
candidate for a slot after their new time.

**Roster, invented patients without contacts** (one had Pavel's approved e-mail until the live
demo, ticket 10, showed each offer page; dropped 2026-12-14), all in the one shared calendar:
- the patient who cancels, the same one every cycle, outside the candidates;
- 6 candidates with an appointment of the eligible type 1 to 6 weeks after the first freed slot;
- 2 requests of the eligible type with the interest tag and no appointment;
- 1 follow-up: a request of a non-eligible type after the freed slot, never a candidate.

Since ticket 10 (2026-12-14) the roster has 22 patients over four request types in the one
calendar: "Objednání vyšetření" for the patient who cancels, the six weekly candidates, two of
the five appointments to cancel and the tagged requests; "Pracovně-lékařská prohlídka" and
"Posudek o zdravotní způsobilosti k řízení vozidla" (both eligible, 20 minutes) for the five
Thursday candidates and three appointments to cancel; "Objednání na odběr" (never eligible) for
three patients. A freed slot goes only to its own type's candidates. Since ticket 13 (2026-12-15)
28 patients: "Zdravotní obtíže" and "Potvrzení pro potřeby školy/školky", which the clinic may
switch on, have two later candidates and one appointment to cancel each. The seed checks every type
against `ELIGIBLE_REQUEST_TYPE_IDS` and the shared calendar before a reset deletes anything.

No patient starts with an answer (opt-out, late acceptance): behaviour comes from Pavel's clicks.
Time thins the pool: a candidate whose appointment the freed slot passes drops out, so three
cycles fit a day or two; then reset.

**Clean reset:** deletes every patient of the test clinic (`DELETE /patientRecords`, also
patients added by hand in the app), then seeds. Only with `--go`, Pavel's go per run (CLAUDE.md
rule 5), only against `api.medevio.dev`. Afterwards it checks the three "Dřívější termín: …"
request tags still exist (the delete reports deleted tags without saying which; the API cannot
create tags, so a missing one is recreated in the app).

**Cancel:** `.../cancel` on the patient's behalf, only with `--go`, Pavel's go per run.

The API can only search calendars, not create them, so the calendar filter is shown by unit tests
(04), not by the seed.

## Done when
- [x] The seed on an empty clinic creates the roster; a second run creates nothing.
- [x] Three cancel cycles without a reset each leave a freed slot with at least three candidates
      (counted by the seed's printout until 04's dry run exists); the follow-up is never one.
- [x] A reset brings the clinic back to the roster, with the three tags in place.
- [x] Noted: a request of a type that requires a reservation can exist without one.
- [x] Noted: the reason after a patient's cancel is `MANUAL` with the text sent; the clinic's
      cancel takes no text per the spec and is `MANUAL` too (its stored text unchecked). Whether
      marking a request done again right after a message leaves a trace moved to 05.

That answers carry over between cycles (opt-out, late acceptance) is checked in 10, once offers
and the patient page exist.

## Blocked by
01.

## First seed (2026-12-13)
Before the reshape, `pnpm seed --write` imported six of the roster (external ids under
`slot-refill-seed`): Eva Pokusná (cancels; appointment Mon 14 Dec 11:30), Lucie Ukázková, Tomáš
Smyšlený, Petr Vzorový (eligible appointments 21 Dec, 28 Dec, 4 Jan; Petr has Pavel's e-mail),
Hana Zájemná (tagged, no appointment), Karel Odběrový (follow-up Tue 15 Dec). The reshaped
roster moves Pavel's e-mail to the latest candidate (`later-6`), so it needs a reset: the seed
refuses a second patient with an e-mail (rule 4) and says so. The clinic also holds "Patient
Zero", added by hand with an e-mail; a reset deletes it too.

Found on the first reset: `DELETE /patientRecords` defaults to a soft flush, which skipped all
7 records, deleted nothing and still answered `success: true`; the spec does not say why it
skips. The reset now asks for `hardFlush=true` and stops before seeding when anything is skipped.

The hard reset (2026-12-13) deleted 7 patient records, 7 requests, 6 appointments and 7 clinic
bindings (patients 0, tags 0), then seeded all 10: the appointment to cancel Mon 14 Dec 12:00,
candidates 21 Dec to 25 Jan, Hana and Ivana tagged, Karel's follow-up Tue 15 Dec. A second seed
run planned nothing.

Cycle 1 (2026-12-13): `pnpm seed:cancel --go` cancelled Eva's Mon 14 Dec 12:00. Stored:
`canceledReason: MANUAL`, `canceledReasonText` "Nemohu přijít (testovací zrušení)"; her request
reopened (`ACTIVE`). Candidates for the slot: six later appointments (21 Dec to 25 Jan) and two
tagged; the follow-up is not one. Per the spec the clinic's cancel takes no reason text and also
stores `MANUAL`; what text it leaves is unchecked (needs a clinic cancel, Pavel's go).

Cycle 2 (2026-12-13): the seed booked Eva Mon 14 Dec 12:30 (12:00 was under a day ahead by
then) and planned nothing else; the cancel stored the same `MANUAL` and text. Candidates
unchanged: eight, the follow-up not one.

Cycle 3 (2026-12-13): the seed booked Eva on Mon 14 Dec 12:30 again, the slot cycle 2 freed;
the cancel stored the same reason. Candidates unchanged: eight, the follow-up not one.

Open for cycles with the extension running: the next cycle's seed books the first slot a day
ahead, which can be the slot the last cycle freed while it is still being offered. Start the next
cycle once that slot is refilled or past, or have the seed skip it (decided in 10; cycle 3 hit exactly this).

Commands: `pnpm seed` (plan and roster state; `--write` creates), `pnpm seed:cancel`
(`--go` cancels), `pnpm seed:reset` (`--go` deletes every patient, checks the tags, seeds).

Answered: the API created Hana's request of "Objednání vyšetření" (`requiresReservation: true`
per `pnpm clinic-context`) with no `timeSlotInput`.
