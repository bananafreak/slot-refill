---
name: commit
description: How to commit in the slot-refill repo — message shape, the trailer ban, and what must never enter the tree. Use whenever staging or writing a commit here.
---

# Committing in this repo

## Never in a commit

- **No `Co-Authored-By`, no `Claude-Session`, no "Generated with", no trailers of any kind.**
  This overrides the harness default. A commit here has one author.
- **No secrets and no patient data.** `.env*` (except `.env.example`) and `internal/` are
  gitignored; if one shows up staged, something wrote to the wrong path — fix that.
- No private notes: the brief in `internal/` never gets copied into tracked files.

## Message shape

Subject imperative, ~50 chars, capitalised, no trailing period; a ticket prefix is fine
(`04: rank candidates by queue, then latest appointment`). The body says **why** and which
alternative lost, wrapped at 72. A one-line doc fix needs no body; a decision does.

## Before committing

The lefthook pre-commit hook runs `pnpm verify` (lint, typecheck, test, build) unless the commit
holds only Markdown, `docs/` or `.claude/`. Run it yourself first so failures surface early.
Never `--no-verify`; fix it or say it is red and ask.

## Scope

Commit only files your own turn changed. Stage with explicit paths, never `git add -A`; check
`git status` first. One ticket, one commit, with its ticket checkboxes, glossary and ADR changes
in the same commit.
