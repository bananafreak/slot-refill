# Slot refill

A Medevio clinic extension: when a patient cancels, it offers the freed slot to patients who can
come earlier and moves the first one who accepts. Next.js (App Router) on Vercel, TypeScript, pnpm,
Node 24. Calls the Medevio API with a clinic API key, server-side only.

@AGENTS.md

Read before working: `GLOSSARY.md` (domain words), `docs/adr/` (decisions and what lost),
`docs/features/` (tickets, one per step), `docs/medevio-extensions-guide.md` (Medevio guide digest).
The internal brief lives in `internal/` (gitignored): read it for product rules and the API
reference; never copy its private notes into the repo.

## Hard rules

1. The API key and every Medevio call stay on the server. Nothing with a secret gets a
   `NEXT_PUBLIC_` prefix, reaches a client component, a log line or an error message.
2. Send the browser only the fields the UI shows. Never take the clinic or a patient from a URL
   parameter; patient pages trust only their signed link.
3. Nothing moves without the patient's click. Every move uses `rejectOverlap: true` and re-checks
   the slot, the reservation and the request first.
4. Test data only: invented patients, never real personal or health data. Patients have no phone
   or e-mail unless Pavel approved that one patient.
5. We run against `https://api.medevio.dev`; the docs show `.cz`. Destructive calls
   (`DELETE /patientRecords`, cancelling on a patient's behalf) only with Pavel's go for that run.
   Exception: the live demo's "Zrušit" (seeded test patients only) and "Reset" (test clinic and
   test API only) buttons, ticket 10: a click there is the go.
6. API facts come from the OpenAPI spec (download it, query one path with `jq` or Python), not
   from memory. Next.js facts come from `node_modules/next/dist/docs/` or Context7.
7. Root-cause fixes only; a bug fix starts with a failing test. One retry, then stop and say why.

## Conventions

- Code, docs, ADRs and commits in English; UI copy and README in Czech.
- Words from `GLOSSARY.md` in code and UI; a changed term or behaviour updates the glossary and,
  for a real trade-off, an ADR in the same commit.
- Domain logic (freed slots, candidates, queue, waves) lives in pure functions with Vitest tests;
  routes and server actions stay thin.
- Files over ~250 lines are a signal to split.
- Commits: see `.claude/skills/commit`. Finish work with `/done`.

## Commands

```
pnpm install            # also installs the lefthook pre-commit hook
pnpm dev                # local server, reads .env.local (see .env.example)
pnpm verify             # lint + typecheck + test + build; the pre-commit hook runs it
pnpm format             # biome autofix
pnpm clinic-context     # read-only: checks the key, prints calendars, request types, tags
pnpm dry-run [id]       # read-only: what a run would offer; with a reservation id, as if announced
pnpm offers [id]        # a real run: sends the offers dry-run shows (test clinic only)
pnpm seed               # test data plan and roster; --write adds what is missing (ticket 02)
pnpm seed:cancel        # shows the seeded appointment to cancel; --go cancels it (Pavel's go)
pnpm seed:reschedule    # shows Lucie's move a week later as the patient; --go moves it (Pavel's go)
pnpm seed:reset         # shows what a reset deletes; --go wipes the test clinic and seeds (Pavel's go)
pnpm simulate [id]      # the simulation's scenarios against a fake Medevio; no API call (ticket 12)
```

## Reports

End with a dense report: what changed and where, why, how it was verified, open questions.
No recap of the conversation. Every handoff ends with a ready command or URL using a full path.
