import { type MedevioClient, MedevioError } from "../medevio/client.ts";
import { ms } from "../planner/offer-state.ts";
import {
  page,
  requestDetail,
  requestFields,
  reservationRow,
} from "./fake-rows.ts";
import type { FakeRequest, FakeState } from "./fake-state.ts";

// Medevio in memory for the simulation (ticket 12, ADR-006): the endpoints the extension calls,
// behind the same client interface, so the real adapter and planner run against it. Shapes and
// behaviour follow OpenAPI 1.0.46 and the spec's Further Notes; anything assumed beyond them is in
// FAKE_ASSUMPTIONS, which the report lists. Any other call is refused, so a new call the flow
// starts to make shows up as a failure, not as a silent success.

export const FAKE_ASSUMPTIONS = [
  "Volné sloty jdou v bloku kalendáře od jeho začátku po délce typu požadavku; slot je volný, když se nepřekrývá s žádným platným termínem v kalendáři.",
  "Hledání termínů bere `since` a `until` na začátek termínu, obě meze včetně.",
  "Hledání požadavků podle štítků vrací požadavek s kterýmkoli z nich.",
  "Zrušení pacientem znovu otevře hotový požadavek (zadání: zrušení jménem pacienta požadavek otevře).",
  "Webhook přijde 5 sekund po změně; tělo má tvar, který Medevio poslalo 13. 12. 2026.",
  "Dva souběžné přesuny do jednoho termínu se vyřídí jeden po druhém, druhý s `rejectOverlap` odmítnut (spec to má jako otevřenou otázku; scénář „Dva pacienti kliknou „Chci tento termín“ ve stejnou chvíli“ na tom stojí).",
  "Uživatel klíče smí objednávat přes jiné události: překryv odmítne jen `rejectOverlap: true`.",
  "Přesun s jiným `patientId` odpovídá 400 VALIDATION_FAILED, požadavek čekající na platbu 400 PAYMENT_REQUIRED (kódy odhadnuté; OpenAPI uvádí jen 400).",
  "Požadavek sesterské kliniky odpovídá pod touto klinikou 404; typy požadavků vyžadují termín.",
  "Přesun termínu pacientem v aplikaci zruší starý termín, založí nový pod týmž požadavkem, znovu otevře hotový požadavek a pošle webhook `reservationChangedByPatient` s id nového termínu a `originalStart` starého.",
];

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
type Body = Record<string, unknown>;

const REQUEST = /^\/patientRequests\/([^/?]+)$/;
const MESSAGES = /^\/patientRequests\/([^/?]+)\/messages(?:\?(.*))?$/;
const RESOLVE = /^\/patientRequests\/([^/?]+)\/resolve$/;
const RESCHEDULE = /^\/calendar\/reservations\/([^/?]+)\/reschedule-by-clinic$/;

export class FakeMedevio {
  readonly client: MedevioClient;
  readonly state: FakeState;

  constructor(state: FakeState) {
    this.state = state;
    const call =
      (method: Method) =>
      async <T>(path: string, body?: unknown): Promise<T> => {
        // A real call never answers in the same tick: concurrent clicks interleave as they would.
        await Promise.resolve();
        return structuredClone(this.handle(method, path, body as Body)) as T;
      };
    this.client = {
      get: call("GET"),
      post: call("POST"),
      put: call("PUT"),
      patch: call("PATCH"),
      delete: call("DELETE"),
      me: async () => ({ id: "00000000-0000-4000-8000-0000000000aa" }),
      clinic: async () => ({ ...state.clinic }),
    };
  }

  private handle(method: Method, path: string, body: Body = {}): unknown {
    const key = `${method} ${path}`;
    if (key === "POST /calendar/search") return this.state.calendars;
    if (key === "POST /patientRequestTypes/search")
      return this.state.requestTypes.map((type) => ({
        ...type,
        requiresReservation: true,
      }));
    if (key === "GET /tags?type=patient_request") return this.state.tags;
    if (key === "POST /calendar/reservations/search")
      return page(this.searchReservations(body), body);
    if (key === "POST /calendar/available-slots/search")
      return this.availableSlots(body);
    if (key === "POST /patientRequests/search")
      return page(this.searchRequests(body), body);
    let match = RESCHEDULE.exec(path);
    if (method === "POST" && match)
      return this.reschedule(match[1] as string, body);
    match = MESSAGES.exec(path);
    if (match && method === "GET")
      return this.readMessages(match[1] as string, match[2] ?? "");
    if (match && method === "POST")
      return this.sendMessage(match[1] as string, body);
    match = RESOLVE.exec(path);
    if (method === "PUT" && match) return this.resolve(match[1] as string);
    match = REQUEST.exec(path);
    if (match && method === "GET")
      return requestDetail(this.state, this.ownRequest(match[1] as string));
    if (match && method === "PATCH")
      return this.patchTags(match[1] as string, body);
    throw new MedevioError(501, "NOT_IN_FAKE", `Fake Medevio: ${key}`);
  }

  private searchReservations(body: Body) {
    const filter = (body.filter ?? {}) as {
      since?: string;
      until?: string;
      canceled?: boolean;
      calendarIds?: string[];
      patientRequestFilter?: { userECRFIds?: string[]; tags?: string[] };
    };
    const types = filter.patientRequestFilter?.userECRFIds;
    const tags = filter.patientRequestFilter?.tags;
    return this.state.reservations
      .filter((r) => {
        const request = this.state.request(r.requestId);
        if (filter.since && ms(r.start) < ms(filter.since)) return false;
        if (filter.until && ms(r.start) > ms(filter.until)) return false;
        if (filter.canceled !== undefined)
          if (filter.canceled !== (r.canceledAt !== null)) return false;
        if (filter.calendarIds?.length)
          if (!filter.calendarIds.includes(r.calendarId)) return false;
        if (types?.length && !types.includes(request.typeId)) return false;
        if (tags?.length && !tags.some((t) => request.tagIds.includes(t)))
          return false;
        return true;
      })
      .sort((a, b) => ms(a.start) - ms(b.start))
      .map((r) => ({
        ...reservationRow(r),
        patientRequest: requestFields(
          this.state,
          this.state.request(r.requestId),
        ),
      }));
  }

  private searchRequests(body: Body) {
    const filter = (body.filter ?? {}) as {
      tags?: string[];
      userECRFIds?: string[];
    };
    return (
      this.state.requests
        // Requests awaiting payment are left out of this search (spec: Candidates).
        .filter((r) => r.paymentStatus !== "UNPAID")
        .filter(
          (r) =>
            !filter.tags?.length ||
            filter.tags.some((t) => r.tagIds.includes(t)),
        )
        .filter(
          (r) =>
            !filter.userECRFIds?.length ||
            filter.userECRFIds.includes(r.typeId),
        )
        .map((r) => ({
          ...requestDetail(this.state, r),
          isInClinic: r.inClinic,
        }))
    );
  }

  private availableSlots(body: Body) {
    const typeId = body.userECRFId as string;
    const filter = body.filter as {
      calendarIds?: string[];
      since: string;
      until: string;
    };
    const type = this.state.requestTypes.find((t) => t.id === typeId);
    if (!type || !filter?.since || !filter.until)
      throw new MedevioError(400, "VALIDATION_FAILED", "Fake: slot search");
    const length = type.reservationLength * 60_000;
    const since = ms(filter.since);
    const until = ms(filter.until);
    // Parsed once: a run asks for slots often, over every block of ten weeks.
    const booked = this.state.reservations
      .filter((r) => !r.canceledAt)
      .map((r) => ({
        calendarId: r.calendarId,
        from: ms(r.start),
        to: ms(r.end),
      }));
    const slots = [];
    for (const block of this.state.blocks) {
      if (!type.calendarIds.includes(block.calendarId)) continue;
      if (filter.calendarIds?.length)
        if (!filter.calendarIds.includes(block.calendarId)) continue;
      const blockEnd = ms(block.end);
      if (blockEnd <= since || ms(block.start) > until) continue;
      for (let s = ms(block.start); s + length <= blockEnd; s += length) {
        if (s < since || s > until) continue;
        const taken = booked.some(
          (r) =>
            r.calendarId === block.calendarId &&
            r.from < s + length &&
            s < r.to,
        );
        if (taken) continue;
        const start = new Date(s).toISOString();
        const end = new Date(s + length).toISOString();
        slots.push({
          calendarId: block.calendarId,
          start,
          end,
          windowId: block.id,
          type: "regular",
          organizer: null,
          participants: [],
        });
      }
    }
    // ISO strings in UTC sort as their times do.
    return slots.sort((a, b) => a.start.localeCompare(b.start));
  }

  private reschedule(reservationId: string, body: Body) {
    const old = this.state.reservations.find((r) => r.id === reservationId);
    if (!old) throw new MedevioError(404, "NOT_FOUND", "Fake: no reservation");
    const request = this.state.request(old.requestId);
    const slot = body.timeSlotInput as {
      start: string;
      end: string;
      calendarId: string;
    };
    const refuse = (status: number, code: string) => {
      this.state.record({ kind: "refused", requestId: request.id, code });
      return new MedevioError(status, code, `Fake: move refused (${code})`);
    };
    if (old.canceledAt) throw refuse(409, "RESERVATION_ALREADY_CANCELED");
    if (body.patientId !== request.patientId)
      throw refuse(400, "VALIDATION_FAILED");
    if (request.paymentStatus === "UNPAID")
      throw refuse(400, "PAYMENT_REQUIRED");
    // The key's user may book over other events (FAKE_ASSUMPTIONS): only the flag refuses an
    // overlap. The reservation being moved never collides with itself.
    if (
      body.rejectOverlap === true &&
      this.state.occupied(slot.calendarId, slot.start, slot.end, old.id)
    )
      throw refuse(400, "CALENDAR_CAPACITY_EXCEEDED");
    const moved = this.state.moveReservation(
      old,
      { ...slot, note: typeof body.note === "string" ? body.note : old.note },
      "clinic",
    );
    return { ...reservationRow(moved), previousReservationId: old.id };
  }

  private readMessages(requestId: string, query: string) {
    this.ownRequest(requestId);
    const params = new URLSearchParams(query);
    const limit = Number(params.get("limit") ?? 100);
    const after = params.get("afterMessageId");
    const thread = this.state.messages.filter((m) => m.requestId === requestId);
    const from = after ? thread.findIndex((m) => m.id === after) + 1 : 0;
    return thread.slice(from, from + limit).map((m) => ({
      id: m.id,
      createdAt: m.createdAt,
      senderType: m.senderType,
      origin: m.origin,
      text: m.text,
    }));
  }

  private sendMessage(requestId: string, body: Body) {
    const request = this.ownRequest(requestId);
    const clientMessageId = body.clientMessageId;
    const text = body.text;
    if (typeof clientMessageId !== "string" || typeof text !== "string")
      throw new MedevioError(400, "VALIDATION_FAILED", "Fake: message body");
    if (text.length > 700)
      throw new MedevioError(400, "VALIDATION_FAILED", "Fake: over 700");
    // A repeated id returns the first call's message and sends nothing.
    const first = this.state.messages.find(
      (m) => m.requestId === requestId && m.clientMessageId === clientMessageId,
    );
    if (first) return [first];
    const message = this.state.storeMessage(request, clientMessageId, text);
    // Stored, then refused for want of a channel; a done request stays done.
    if (!this.state.patientOf(request).reachable)
      throw new MedevioError(400, "NO_RECIPIENT", "Fake: no channel");
    request.doneAt = null;
    return [message];
  }

  private resolve(requestId: string) {
    const request = this.ownRequest(requestId);
    request.doneAt = this.state.now().toISOString();
    this.state.record({ kind: "resolve", requestId });
    return requestDetail(this.state, request);
  }

  private patchTags(requestId: string, body: Body) {
    const request = this.ownRequest(requestId);
    const add = (body.addTagIds ?? []) as string[];
    const remove = (body.removeTagIds ?? []) as string[];
    const known = new Set(this.state.tags.map((t) => t.id));
    if (![...add, ...remove].every((id) => known.has(id)))
      throw new MedevioError(404, "NOT_FOUND", "Fake: unknown tag");
    request.tagIds = [
      ...new Set([
        ...request.tagIds.filter((t) => !remove.includes(t)),
        ...add,
      ]),
    ];
    this.state.record({ kind: "tags", requestId, add, remove });
    return requestDetail(this.state, request);
  }

  /** A sister clinic's request answers 404 under this clinic, as an unknown one does. */
  private ownRequest(requestId: string): FakeRequest {
    const request = this.state.requests.find((r) => r.id === requestId);
    if (!request?.inClinic)
      throw new MedevioError(404, "NOT_FOUND", "Fake: no such request");
    return request;
  }
}
