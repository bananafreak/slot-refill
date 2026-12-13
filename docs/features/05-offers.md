# 05 · Offers in waves

Status: todo

## What to build
A run that sends offers: a wave per freed slot sized by urgency (5 within 48 h, else 3, config), one message per patient with a signed
24-hour link, `clientMessageId` per offer, the "Dřívější termín: nabídka odeslána" tag, the stop switch
(`STOPPED`, no offers at all). The message also says that declining or missing the offer keeps the
current appointment. A request that was done before the offer is marked done again right after
it (`PUT .../resolve`), so the clinic's list stays clean (interim rule, see the spec). Message text
in the brief.

Second pass, after the first end-to-end move: quiet hours (config, default 20:00–8:00), next wave
after 1 h or half the time to the slot.

## Done when
- [ ] Running twice, or a cancellation event and a sweep at once, sends nothing new.
- [ ] Offers show up in the request threads in Medevio.
- [ ] Noted (from 02): does marking a request done again right after a message leave any trace
      for the clinic (list, notification, history)?

## Blocked by
04.
