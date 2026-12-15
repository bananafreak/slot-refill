# 14 · Why nobody was offered

Status: WIP spec (2026-12-14), to be grilled; not built for the submission (README lists it
under known limits)

## What to build
When a freed slot goes to nobody, the clinic sees why, in the demo and the overview, instead of
"Nabídky nedorazily". The run already knows: a time it leaves has a reason (not eligible, within
the lead time, beyond the window, taken, stopped…), and a candidate it skips has one (opted out,
appointment passed, payment, another request…). Today only the dry run prints them.

Case that started it (2026-12-14): a cancelled "Pracovně-lékařská prohlídka" sent nothing because
the deployment did not yet know the type; the demo said only that offers did not arrive.

## Draft rules
- One line per freed slot with no offer: the reason in Czech, e.g. "pozdější termín tohoto typu
  nikdo nemá", "méně než 3 hodiny předem", "tento typ se nenabízí".
- A cancellation the extension never heard of (no webhook) says so: "Medevio o zrušení nedalo
  vědět".
- Skipped candidates are shown only as a count with the reasons, never their names on a page a
  patient could see.

## Open questions (recommendation in brackets)
1. Where do the reasons come from without a store of our own (ADR-004)? (Recomputed on each read
   from the same snapshot the run uses, like the dry run does.)
2. In the demo, on the slot in the calendar or in the trace table? (Trace table, the row's result.)
3. The overview too, or the demo only? (Both: the clinic needs it more than the demo.)
4. How long does the demo wait before it shows "no webhook"? (The current 30 s.)

## Done when
- [ ] A freed slot with no offer shows its reason in the demo and the overview.
- [ ] A missed webhook is told apart from "nobody fits".

## Blocked by
07, 10.
