# 01 · Medevio access and clinic context

Status: todo

## What to build
A server-only Medevio client (base URL, clinic slug, key from env; unwraps `data`, maps the error
shape) and a script that checks the key (`GET /external/v1/user/me`) and lists calendars, request
types and `patient_request` tags.

## Done when
- [ ] The key works against the test clinic.
- [ ] We know the calendar ids, the request type ids (`userECRFId`) and the three tag ids.

## Blocked by
Nothing. The key works (checked read-only 2026-12-13) and the three tags exist.
