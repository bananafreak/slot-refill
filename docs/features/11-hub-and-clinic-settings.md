# 11 · Hub and clinic settings

Status: step 1 built (2026-12-14)

## What to build
A hub on the root, in three steps:
1. **Hub.** A full-width hero with the product case in short ("Medevio Connect · product case",
   the promise, one sentence on what it does), then three cards, each with its own icon and colour:
   product case, live demo, clinic. The overview (07) moves off the root to the clinic's own address.
2. **Settings, read-only.** A second tab of the clinic: every request type from Medevio, whether it
   is an eligible request type, and its calendars. A change is still made by the administrator.
3. **Settings saved** (after the submission): the clinic picks its eligible request types itself,
   stored in Vercel Global Config with the environment variable as the fallback; an ADR then.

## Rules
- The hub is public and `noindex`. Without the clinic cookie the demo and clinic cards are locked
  and the hub says nothing about the clinic; with it, the clinic card shows running or stopped and
  how many types are eligible.
- The hub reads settings only, never Medevio, so it loads when Medevio does not.
- The clinic link lands on the hub.
- The demo card opens only over the test clinic (10).

## Done when
- [x] The root shows the hero and three cards; the overview loads at its new address.
- [x] Without the cookie only the product case opens; with it, the clinic card shows its state.
- [ ] Settings tab lists the clinic's request types and marks the eligible ones (step 2).

## Blocked by
07, 10.

## Result (2026-12-14, step 1)
- The hub on the root; the overview at `/klinika`, its period links with it. The overview's own
  link to the demo is gone: the hub carries it. The overview and the demo link back to the hub.
- Checked in the browser without the cookie, desktop and phone width. The open state is covered by
  tests; Pavel checks it through the clinic link.

## Result (2026-12-14, menu)
- The demo and the clinic carry a one-line menu instead of the eyebrow breadcrumb: the hub's name
  on the left, the three parts on the right, the current one underlined. It reads the same access
  as the hub's cards, so a part the hub locks is locked in the menu too. Breadcrumbs lost: two
  levels deep they only linked back to the hub. The offer page has no menu. The product case page
  stays one self-contained file in docs/; its route puts the same menu in as it serves it, so the
  route now reads the cookie and is no longer static.
- Checked in the browser with the cookie: clinic on desktop, a menu click to the demo, the demo at
  phone width, the product case at both widths and its menu click to the clinic.
- The demo and the clinic open with a short line on what the page shows; the clinic's name and the
  demo's "Testovací klinika" are gone (the heading stays for screen readers), and the demo's header
  line under Reset with them. The product case page lost its "stav k" line.
- The intro is a callout in its part's colour and icon from the hub's card; the part colours moved
  from the hub to the root variables so both use them.
- "Zkontrolovat teď" is gone from the clinic page, which now only reads: the schedule sweeps (spec
  story 9 dropped, ADR-003 amended).

## Result (2026-12-14, instant moves)
- A move to the demo or the clinic waited for every Medevio read (0.6–0.85 s locally, nothing sent
  before): a dynamic page without a loading state is neither prefetched nor streamed. Each now has
  one, the intro and grey blocks in the shape of the page, so the move shows it at once (first byte
  0.02 s locally) and the data streams in.
- The two pages sit in a route group whose layout holds the menu, so a move keeps the menu and the
  current part comes from the path.
- Checked in the browser: menu click to the demo shows the intro in 66 ms and the panes after ~1 s;
  the menu element survives the move; neither a demo refresh nor a period link brings the blocks
  back. Not measured on Vercel.
