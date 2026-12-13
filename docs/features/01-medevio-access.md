# 01 · Medevio access and clinic context

Status: done

## What to build
A server-only Medevio client (base URL, clinic slug, key from env; unwraps `data`, maps the error
shape) and a script that checks the key (`GET /external/v1/user/me`) and lists calendars, request
types and `patient_request` tags.

## Done when
- [x] The key works against the test clinic.
- [x] We know the calendar ids, the request type ids (`userECRFId`) and the three tag ids.

## Blocked by
Nothing. The key works (checked read-only 2026-12-13) and the three tags exist.

## Result (2026-12-13)
`pnpm clinic-context` prints them; read-only. The test clinic has:
- One calendar, shared (no doctor): `43bf2676-8c89-40ca-9788-e6314160be7c`.
- Eligible type "Objednání vyšetření" `a62ea4f5-4f75-427f-8f0e-d93b66aa7d23` (30 min). A second
  type with the same name, `c09b026a-4b1e-4a87-ba3f-85f83cb36bd0`, is offered by no calendar; ignore it.
- Non-eligible type "Objednání na odběr" `cd016512-2ca5-4a87-bf3d-3e870b483764` (30 min).
- Tags (resolved by name when the extension runs): interest
  `52bc8315-efa6-4db6-80ac-c2ed1c1ed33b`, opt-out `aad9ec66-b6a5-46aa-b70d-61d5d251e439`,
  offer sent `4369738a-0daa-4eab-b056-7975f8e93664`.

The only calendar is shared (`userId` null), so "the same doctor" cannot come from the
calendar's owner; ADR-002 now says it is the same primary calendar.
