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

## Findings carried forward
- From 0: a freed slot nobody can take reads "čeká na nabídku" for hours (st 27. 1. after Petr's
  move); it reads as if something were still coming. Check in 1, word in 2.
- From 0: the clinic overview shows "Obnovená kapacita 0 h" next to "Znovu obsazeno 67 %" while
  a chain runs; check in 1 whether that is right, word in 2.
- From 0: the clinic overview says "od 13. 12. 2026" with "30 dní" selected; check in 1.
- From 0: tab titles on Klinika and Nastavení lack the section; titles across pages differ (2).
- From 0: on a phone the top menu does not fit, "Klinika" is cut at the edge (3/4).
- From 0: on a phone the demo's patient pane is a tall, mostly empty box (3).
- For 6: Reset the demo last, so a reviewer starts from the seeded clinic.

## Done when
- [x] 0 Production smoke passes or its breaks are fixed. (All pages desktop and mobile, no
  console errors or 4xx; Reset, Zrušit, five offers, "Beru", move and the next link of the chain
  all work in production.)
- [ ] 1 Hard-rule and bug pass done, bugs fixed with tests, remarks listed.
- [ ] 2 Copy pass done.
- [ ] 3 Live demo nits fixed.
- [ ] 4 Clinic nits fixed.
- [ ] 5 History checked.
- [ ] 6 Docs match, walk-through done, submission text ready.
