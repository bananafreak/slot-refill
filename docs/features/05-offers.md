# 05 · Offers in waves

Status: first pass done (2026-12-13); next wave built in the second pass (2026-12-15); quiet
hours not built

## What to build
A run that sends offers: a wave per freed slot sized by urgency (5 within 48 h, else 3, config), one message per patient with a signed
24-hour link, `clientMessageId` per offer, the "Dřívější termín: nabídka odeslána" tag, the stop switch
(`STOPPED`, no offers at all). The message also says that declining or missing the offer keeps the
current appointment. A request that was done before the offer is marked done again right after
it (`PUT .../resolve`), so the clinic's list stays clean (interim rule, see the spec). Message text
in the brief.

Second pass, after the first end-to-end move: quiet hours (config, default 20:00–8:00), next wave
after 1 h or half the time to the slot.

### Second pass: the next wave (grilled 2026-12-15)
- A freed slot still free gets another wave once an hour has passed since its last wave, or half
  the time that was then left to the slot, whichever is sooner. Measured from the slot's latest
  offer message (ADR-004: no store); the sweep sends it, so up to 15 minutes late.
- Each wave has the first wave's size, judged when it goes (5 within 48 h, else 3).
- No limit on waves: they end when no candidate is left, the slot is within MIN_LEAD_HOURS, or the
  stop switch is on.
- Only time counts: every patient of a wave declining does not send the next one sooner.
- Earlier waves stay in: their links run 24 h and the first to accept wins; a late acceptance
  queues as before. One open offer per patient and the 7-day pause hold for every wave.
- Quiet hours stay out: a wave may go at night, like a first wave after a night cancel.
- The run cap counting dead slots stays a known issue (ticket 15).
- The live demo gets "Poslat další vlnu" next to Reset: a normal run that treats every offered
  slot's next wave as due now; every other rule holds. Test clinic only, like Zrušit and Reset.
  No shifting of time: links and messages carry real times.

## Done when
- [x] Running twice, or a cancellation event and a sweep at once, sends nothing new (unit tests;
      live repeat with the first send).
- [x] Offers show up in the request threads in Medevio.
- [x] Noted (from 02): does marking a request done again right after a message leave any trace
      for the clinic (list, notification, history)? Not answerable here: the test patients have
      no channel, and an undelivered message leaves a done request done. Moved to the spec's
      questions for the call and the product case's "Doručení nabídky" card.

- [x] Second pass: the next wave goes by the rule above (unit tests; the simulation's two wave
      scenarios match); the demo's button sends it at once (not yet clicked in production).
      The half-time rule binds only with MIN_LEAD_HOURS under 1: with the default 3 hours a slot
      under 2 hours away is no longer offered, so in practice the next wave goes after the hour.
      Three first-wave scenarios now end before a next wave could go.

## Blocked by
04.

## Result (2026-12-13, first pass)
- `planRun` now returns `steps` (send-offer, add-tag, mark-done) and a `wave` per freed slot
  (`src/lib/planner/waves.ts`), tested in `offers.test.ts`; scenario helpers moved to
  `test-clinic.ts`. Wave of `WAVE_SIZE_URGENT` (5) when the slot starts within `URGENT_HOURS` (48,
  real hours), else `WAVE_SIZE` (3); `STOPPED=true` plans no steps. A malformed value refuses the
  run.
- Who was offered what is read back from our messages (`offer-message.ts`; ADR-004 addendum):
  Medevio does not return `clientMessageId`. So the sweep keeps going with an offered slot (source
  `offered`), a slot's wave counts patients already offered, and a repeat sends nothing.
  `clientMessageId` is `offer:<calendar>:<slot start>` as the second guard.
- One open offer per patient: a patient whose tagged request got our offer in the last 24 h + 7 days
  gets no new one (the open link, then the pause; this closes 04's second pass). Exception
  (ADR-007, 2026-12-14): a slot never offered whose every candidate holds an open link goes to the
  best of them, or it would be lost. A reaction removes
  the tag (06) and ends it. Within a run a patient gets one offer, for the nearest slot whose wave
  takes them.
- Offer text (`offerText`): the brief's copy without "nejbližší", since the named slot is the one
  whose wave took the patient and an earlier one may also fit; the page shows all (06). The keep
  sentence reads "Když odmítnete nebo nic neuděláte, váš současný termín zůstává."; a patient
  without an appointment gets neither the bracket nor that sentence.
- Signed link `/nabidka/<token>` (`offer-link.ts`): request id, appointment start, expiry 24 h,
  HMAC-SHA256 cut to 128 bits, 80 characters at most. `readOfferLink` is ready for 06. Needs
  `LINK_SIGNING_SECRET` and `APP_URL` (on Vercel it falls back to the production domain).
- Adapter: the snapshot carries `done` (`doneAt`), the offer-sent tag search, and the threads of
  every eligible request in the clinic (8 at a time); `execute.ts` sends message → tag → `PUT
  …/resolve` and on a failure skips the rest of that request's steps. `pnpm offers [id]` runs for
  real; `pnpm dry-run [id]` shows the wave per candidate (`now`, `earlier`).
- Live send (2026-12-13, cycle 3's slot Mon 14 Dec 12:30, wave of 5): Medevio stored all five
  offers in the threads and answered 400 `NO_RECIPIENT` (the test patients have no app, phone or
  e-mail on an account; Petr's e-mail on the patient record does not count). Done requests stayed
  done. A repeat dry run found all five offered and planned nothing. The run now counts
  `NO_RECIPIENT` as sent, undelivered (Pavel, 2026-12-13): tag and done-again follow, and the
  demo opens the patient page from the link in the stored message. These five stay untagged;
  their slot passes tomorrow.
- Known gaps, accepted for the first pass:
  - An undelivered offer takes a place in the wave: Medevio shows no delivery afterwards. A
    patient with neither the app nor a phone is the only case (a question for the call).
  - A run that dies between the message and the tag (or gets 409 `DUPLICATE_KEY` from an
    overlapping run that then dies) leaves the offer untagged and a done request reopened; nothing
    repairs it. Telling it from a reaction needs 06's traces.
  - Two webhook runs for two different new slots at the same moment can each send the same top
    patient an offer (different message ids). Needs two patients' cancellations within seconds.
  - Every run reads the thread of every eligible request with an appointment in 6 months; watch
    the run time once a real clinic is in reach.
