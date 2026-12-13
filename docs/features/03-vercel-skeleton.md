# 03 · Deployed skeleton with one API call

Status: done

## What to build
The app on Vercel from GitHub `main`, env vars set, the clinic's secret link (token sets an
HTTP-only cookie, redirects to a clean URL), and the overview header showing which clinic it runs
under, read live from the API.

## Done when
- [x] `https://slot-refill.vercel.app` (or fallback name) shows the clinic name behind the link.
- [x] Without the link the page shows nothing about the clinic.

## Blocked by
01; Pavel connects the GitHub repo in Vercel (done 2026-12-13: project `slot-refill`, production
on `https://slot-refill.vercel.app`, the four env vars for this step set in Production).

## Result (2026-12-13)
- Clinic link `/vstup/<token>`: a matching `CLINIC_ACCESS_TOKEN` sets the HTTP-only `clinic_access`
  cookie (30 days, SameSite=Lax, Secure over HTTPS) and 303-redirects to `/`; a wrong token gets
  the same redirect and no cookie. The cookie holds an HMAC of the token, not the token.
- The overview header reads the clinic's name live from `GET /clinics/{clinicSlug}`; without the
  cookie the page says only that it is private.
- Checked locally on a production build: no link, wrong token and a forged cookie show the private
  page with no clinic name in the HTML; the right link shows "Connect test – …".
- Live on production 2026-12-13: Pavel opened the clinic link and saw the clinic name; without
  the cookie the page is private and its HTML has no clinic name.
