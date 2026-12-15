# 15 · Submission polish

Status: in progress (2026-12-15, submission day)

## What to do
No new features. Each step is timeboxed; nothing is rebuilt.

0. Production smoke: walk https://slot-refill.vercel.app as a reviewer would, desktop and mobile,
   "Zrušit" and "Reset" included, console clean. A break here goes first.
1. Code and security: whole-repo pass against the hard rules (key server-side, nothing from a URL,
   no move without the patient's click, test data only) plus a bug hunt. Real bugs are fixed, each
   starting with a failing test; architecture remarks go to a list, not into code. Repo and history
   checked for secrets, real data and text from the internal brief.
2. Web copy: Czech wording, glossary terms and tone fixed directly; content changes proposed, Pavel
   decides.
3. Live demo design: desktop and mobile screenshots, a list of concrete nits, Pavel picks.
4. Clinic design: same as 3.
5. Git history: left as it is (pushed, merges, a rewrite needs a force push). Only checked for
   Claude trailers and anything sensitive.
6. Final: README, glossary, ADRs and tickets match reality (14 stays a marked draft); a 5-minute
   reviewer walk-through; the submission text (link and how to try it).

## Decisions (2026-12-15)
- Order 0 → 1 → 2 → 3/4 → 5 → 6.
- Edits stop at 16:00; after that only step 6.
- No refactors today, however tempting.

## Done when
- [ ] 0 Production smoke passes or its breaks are fixed.
- [ ] 1 Hard-rule and bug pass done, bugs fixed with tests, remarks listed.
- [ ] 2 Copy pass done.
- [ ] 3 Live demo nits fixed.
- [ ] 4 Clinic nits fixed.
- [ ] 5 History checked.
- [ ] 6 Docs match, walk-through done, submission text ready.
