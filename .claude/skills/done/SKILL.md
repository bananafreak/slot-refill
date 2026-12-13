---
name: done
description: Close out a piece of work in slot-refill — verify green, runtime check, ADR and living docs, commit, push to main. Use when Pavel says a task is done, or invokes /done.
---

# Finishing a piece of work

Run the steps in order. Skip a step silently only when it genuinely does not apply.

1. **Verify green.** `pnpm verify`. Red is not done; never `--no-verify`.
2. **Runtime check.** If the change is visible or touches a Medevio call, run it for real
   (`pnpm dev`, or the deployed URL) against the test clinic and say what you looked at.
   Calls that cancel on a patient's behalf or delete data need Pavel's go for that run (the live
   demo's cancel button for seeded test patients excepted, ticket 10).
3. **Security sweep of this diff.** No secret or patient data in a log line, an error message,
   the client bundle, a doc or the commit message; the browser gets only displayed fields.
4. **ADR.** A real trade-off this session (an alternative considered and rejected) gets the next
   `docs/adr/NNN-*.md` from `000-template.md`. The Rejected section is the point.
5. **Living docs.** Tick the ticket's boxes in `docs/features/`; update `GLOSSARY.md` for a
   changed term; README when behaviour visible to Medevio changed. Same commit.
6. **Commit** per the `commit` skill, explicit paths only.
7. **Push.** `git push origin main` is pre-approved for this repo (Pavel, 2026-12-11); Vercel
   deploys from `main`. Never force-push, never delete branches without Pavel's go.
8. **Report.** What changed and where, how it was verified, the deployed URL, open questions.
