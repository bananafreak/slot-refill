# 15 · Submission polish

Status: done (2026-12-15, submission day)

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
  move). Checked in 1: no code bug; no later appointment of that type exists, and the slot may
  still be booked by the front desk. The wording is wrong (2; ticket 14 has the full fix).
- From 0: "Obnovená kapacita 0 h" next to "Znovu obsazeno 67 %". Checked in 1: correct by the
  glossary (a chain counts only when its last link is refilled, which a move rarely does). Say
  so on the page (2).
- From 0: "od 13. 12. 2026" under "30 dní". Checked in 1: the ACTIVE_SINCE floor, not a bug;
  the page should say why (2).
- From 1: Czech tab titles via a root title template; "pozastavené" on the patient page is the
  stop switch, not a pause; the settings notice sends the clinic to a "vypínač" the UI lacks (2).
- From 0: tab titles on Klinika and Nastavení lack the section; titles across pages differ (2).
- From 0: on a phone the top menu does not fit, "Klinika" is cut at the edge (3/4).
- From 0: on a phone the demo's patient pane is a tall, mostly empty box (3).
- For 6: Reset the demo last, so a reviewer starts from the seeded clinic.

## Copy pass (2)
Fixed: tab titles from one root template ("Klinika · Uvolněné termíny"; the offer page keeps
"Dřívější termín"); "bez nabídky" for a slot not offered; a note under "Obnovená kapacita"; the
period says when it starts at the switch-on; the stop switch no longer reads as a pause on the
offer page; the settings notice names the administrator, not a switch the UI lacks; "obnovená"
not "zachráněná" kapacita; no "náhradník"; "ukázka" not "demo"; "řetěz" throughout; vykání and
"pořadí" in the product case's hints; the leftover `claude:search` meta removed.
Content, approved by Pavel: the clinic picks its types in Nastavení (the production row and the
roadmap say so), the product case's illustration is "Ilustrace", not "Simulace", the stop switch
is set by the administrator for now; "Product case" stays in English.

## Demo and clinic nits (3/4, approved by Pavel)
- "Obnovená kapacita" replaced by "Volno odsunuto", average per cancellation (ADR-009): a chain's last slot is never
  ours to fill, so the old number read 0 h in the demo for good.
- The freed-by column reads "Uvolnění" with "zrušení · Eva", not "Uvolnil" over "zrušení: Eva".
- Freed-slot rows are coloured by state, in the overview and the demo's steps: filled, offering,
  no offer, passed empty.
- One live calendar shows no calendar name anywhere (demo, overview rows, settings column).
- The clinic header and the demo calendar list the eligible types as tags, each in the colour the
  demo calendar gives it; one rule colours a type the same on both pages.
- Clinic page review: rows show focus, a chevron that turns when open, a tint under an open row
  and its steps, the state stripe down the steps too; hover only with a mouse; offered and late in
  tabular figures, late blank at zero; "Počítáno od" in the header; search field focus ring; a
  still dot before "Běží"; tabs press to 97 %; switches ease out. Checked in screenshots, desktop
  dark and light, phone.
- Open: Martin's patient frame in the demo showed a few pixels tall while his page should offer
  "Chci být v pořadí". Not reproduced on a plain page, nor in the real demo later (frame as tall
  as its page, 596 px), by then with a new free slot for him.

## Docs and walk-through (6)
- Docs checked against the code: README (settings tab, Blob store, 21 scenarios, the overview from
  the switch-on, known limits incl. the same-type rule and the missing reason for "bez nabídky"),
  glossary (types chosen in Nastavení, the stop switch is the administrator's variable), ADR-002
  and ADR-003 without the sentences their amendments overruled, tickets 09/10/12/13/14 statuses.
  `QUIET_HOURS` is marked unbuilt in `.env.example`.
- Walk-through in production, desktop and phone, after a Reset: Zrušit Eva → five offers within
  seconds → Tomáš "Chci tento termín" → moved, his 30. 12. offered on (chain) → "Poslat další
  vlnu" says nobody is left (every other candidate holds an open offer) → Klinika numbers, a row's
  steps, the patient search → Nastavení (three of five types on by default) → Simulace 21/21.
  No console errors (only Next's CSS preload warnings). Reset last: the seeded clinic waits for
  the reviewer.
- Fixed after the walk-through: a refill within the minute read "za 0 min"; every duration now
  shows at least 1 min (test first).
- Eva again at 16:00 after her cancel: not the product. Ticket 13's session ran the seed's write a
  minute after the cancel; with Eva's appointment gone, the seed booked her the next one to cancel
  (24 h ahead, past the taken 15:00 and 15:30). The final Reset removed it.
- The submission text with a 5-minute walk-through lives in `internal/` (names the recipient).

## Known issues, not fixed today (from 1)
Bugs, reproduced in the simulation:
- A chain's freed slot is dropped once the mover's new appointment has passed: the snapshot reads
  active appointments only from now on, so "our-move" is no longer recognised. Needs the snapshot
  to read from ACTIVE_SINCE; rare, and the read layer is not touched today.
- Re-freeing the same time reuses the offer's message id (`offer:{calendar}:{start}`), so Medevio
  drops the second message while the offer-sent tag is set again. Edge case (the same time freed
  twice and offered to the same patient); fix is `freedAt` in the id.
- The run cap counts dead slots (offered, wave spent, no one left): with ten of them, nearer
  "our-move" slots wait until those pass. The announced slot and "Beru" are fixed (370b1ef).
- Fixed in 2: Reset kept the saved choice of eligible types, though ADR-008 says it deletes it;
  it now clears it first, so a switched-off seed type no longer blocks the reset either.

Security (no critical finding; hard rules 1–3 hold):
- Secrets in URL paths (webhook, clinic link, offer links) reach request logs: limit log access,
  rotate RUN_SECRET and CLINIC_ACCESS_TOKEN after the review.
- The webhook trusts `changeType`; whoever holds RUN_SECRET can announce a clinic's own cancel.
- CLINIC_ACCESS_TOKEN and RUN_SECRET have no length check; neither entry has a rate limit.
- The clinic cookie has no issue time: a copied value lasts until the token rotates.
- Opt-out and "join the queue" still work on an expired link, with no limit.
- `/api/sweep` relies on Vercel keeping schedule targets private (`ce-*` headers are unsigned).
- Fixed: frame, sniffing and noindex headers (df95e2b).

Architecture remarks:
- The hub still reads Vercel Blob on every page for a card status it no longer renders
  (`hubAccess` → `runConfig`); left alone while the hub is being edited.
- About 80 Czech UI strings live in components instead of `copy.cs.json`.
- The access check is repeated in six places; `isTestClinic` is spelled out four times.
- Column headings in the slot tables are `aria-hidden`, so screen readers hear bare numbers; a
  locked menu item gives its reason only in `title`.
- The simulation streams NDJSON to a client parser; server components with Suspense would do.
- `runSeed` prints CLI hints into Vercel logs when Reset calls it.
- CSS lives in three places for the nav; `globals.css` (639) and `demo.css` (582) are long.
- Small untested logic in pages: the period floor (klinika) and the calendar's day grouping (demo).

## Done when
- [x] 0 Production smoke passes or its breaks are fixed. (All pages desktop and mobile, no
  console errors or 4xx; Reset, Zrušit, five offers, "Beru", move and the next link of the chain
  all work in production.)
- [x] 1 Hard-rule and bug pass done, bugs fixed with tests, remarks listed. (History clean: no
  trailers, secrets, contacts or private brief text; lint, typecheck, 243 tests, build and the
  simulation green.)
- [x] 2 Copy pass done.
- [x] 3 Live demo nits fixed. (Panes as cards; calendar rows with the time apart, the name over
  the type and the state; one colour per request type in the calendar and over the patient's
  page; the offer page shows the free time before the patient's own; the patient frame as tall as
  its page; phone menu fits by hiding the name beside the mark; the calendar keeps a shorter
  scroll box on one column, as unrolled it ran 1300 px. Wording left for 2.)
- [x] 4 Clinic nits fixed. (Volno odsunuto, rows coloured by state, type tags, the clinic page
  review above; overview from the switch-on without period filters.)
- [x] 5 History checked (in 1).
- [x] 6 Docs match, walk-through done, submission text ready.
