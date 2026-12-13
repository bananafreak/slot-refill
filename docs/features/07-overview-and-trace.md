# 07 · Overview and trace

Status: todo

## What to build
The clinic overview, built for the questions a clinic actually asks:
- **What did it bring?** Numbers on top for the chosen period, value first: recovered capacity in
  hours (a chain counts once; chains still running show as in progress), share of freed slots
  refilled, average time from freed to refilled, patients moved earlier and days gained. Then the
  cost to patients: messages per move, late accepts, opt-outs.
- **What happened to this slot?** One row per freed slot: who cancelled (or which move freed it),
  how many were offered, the result (refilled by whom and how fast, or the current wave), late
  accepts. Expanding a row shows its steps: offers, declines, opt-outs, the move, queue joins.
- **A patient calls the front desk.** Search by patient: only the slots that involve them, with
  their steps highlighted.

Also: clinic, running or stopped, last run, eligible types (read-only), and the "Zkontrolovat teď"
button. Derived from Medevio on load (ADR-004). No filter by event type: grouping by slot and the
patient search cover it.

## Done when
- [ ] The demo run reads end to end: numbers, one row per freed slot, steps on expand.
- [ ] Searching a test patient shows only their slots and highlights their steps.

## Blocked by
06. The trace is derived from Medevio (ADR-004).
