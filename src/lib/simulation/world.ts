import "server-only";
import { readOfferLink } from "../offer-link.ts";
import type { Choice } from "../planner/choice.ts";
import { isOffer } from "../planner/offer-message.ts";
import type { OfferView } from "../planner/offer-view.ts";
import type { RunConfig } from "../planner/snapshot.ts";
import {
  chooseOnOffer,
  offerFreedSlot,
  readOfferPage,
} from "../run/offer-page.ts";
import { runOffers, runSummary } from "../run/offer-run.ts";
import { readWebhook } from "../webhook.ts";
import {
  addPatient,
  type InventedClinic,
  inventedClinic,
  type PatientSetup,
  prague,
  SIM_START,
} from "./clinic.ts";
import { FakeMedevio } from "./fake-medevio.ts";
import { CHOICE_LABEL, OUTCOME_LABEL, VIEW_LABEL } from "./world-labels.ts";

// The simulation's world (ticket 12): the invented clinic in the fake Medevio, a simulated clock
// and what happens on it. The extension runs as deployed: the webhook's reading and run a few
// seconds after a patient's change, the schedule's sweep every 15 minutes, and a patient's click
// as the offer page's action carries it out (the chain's run right after a move). Nothing waits
// in real time.

const WEBHOOK_DELAY_MS = 5_000;
const SWEEP_MS = 15 * 60_000;
/** More events than any scenario needs: a run that keeps creating work is a loop. */
const MAX_EVENTS = 50_000;

export const SIM_LINK = {
  secret: "simulation-only-link-secret-0000000000",
  baseUrl: "https://simulace.invalid",
};

/** Something the world noted between Medevio's own changes, for the timeline. */
export type Note = { at: string; text: string; afterEvent: number };

type Scheduled = { at: number; seq: number; run: () => Promise<void> | void };

export class World {
  readonly clinic: InventedClinic;
  readonly medevio: FakeMedevio;
  readonly config: RunConfig;
  readonly notes: Note[] = [];
  readonly clicks: {
    patient: string;
    choice: Choice["kind"];
    outcome: string;
  }[] = [];
  readonly views: { patient: string; view: OfferView | { kind: "unknown" } }[] =
    [];
  /** The fake's log from here on is the scenario's; before it, the setup. */
  setupEnds = 0;
  private time = Date.parse(prague(SIM_START));
  private queue: Scheduled[] = [];
  /** What happens to the next webhooks of a patient's change, in turn; delivered once otherwise. */
  private webhookFaults: ("drop" | "twice")[] = [];
  private seq = 0;
  private patients = new Map<string, string>();

  constructor() {
    this.clinic = inventedClinic({ now: () => this.now() });
    this.medevio = new FakeMedevio(this.clinic.state);
    this.config = {
      eligibleTypeIds: [this.clinic.examId, this.clinic.consultId],
      activeSince: new Date(this.time - 24 * 60 * 60_000),
      minLeadHours: 3,
      stopped: false,
      waves: { size: 3, urgentSize: 5, urgentHours: 48 },
    };
  }

  now(): Date {
    return new Date(this.time);
  }

  /** An invented patient; the first name is how a scenario refers to them. */
  patient(fullName: string, setup: PatientSetup): void {
    const first = fullName.split(" ")[0] as string;
    if (this.patients.has(first))
      throw new Error(
        `Two patients named ${first}: scenarios refer to the first name`,
      );
    this.patients.set(first, addPatient(this.clinic, fullName, setup));
  }

  at(local: string, action: () => Promise<void> | void): void {
    this.schedule(Date.parse(prague(local)), action);
  }

  note(text: string): void {
    this.notes.push({
      at: this.now().toISOString(),
      text,
      afterEvent: this.clinic.state.log.length,
    });
  }

  /** The patient cancels their appointment at this Prague time in the app. */
  cancel(name: string, local: string): void {
    const patientId = this.patientId(name);
    const { state } = this.clinic;
    const reservation = state.reservations.find(
      (r) =>
        !r.canceledAt &&
        r.start === prague(local) &&
        state.request(r.requestId).patientId === patientId,
    );
    if (!reservation) throw new Error(`${name} has no appointment at ${local}`);
    state.cancelByPatient(reservation.id);
  }

  private activeExam(name: string, local: string) {
    const reservation = this.examReservations(name).find(
      (r) => !r.canceledAt && r.start === prague(local),
    );
    if (!reservation) throw new Error(`${name} has no appointment at ${local}`);
    return reservation;
  }

  /** The patient moves their own "Kontrola" to another free time in the app. */
  moveOwn(name: string, fromLocal: string, toLocal: string): void {
    const old = this.activeExam(name, fromLocal);
    const start = prague(toLocal);
    const end = new Date(
      Date.parse(start) + (Date.parse(old.end) - Date.parse(old.start)),
    ).toISOString();
    if (this.clinic.state.occupied(old.calendarId, start, end, old.id))
      throw new Error(`${toLocal} is taken`);
    this.clinic.state.moveReservation(
      old,
      { start, end, calendarId: old.calendarId, note: old.note },
      "patient",
    );
  }

  /** The front desk books the patient's "Kontrola" (or another type) at this time itself. */
  deskBooks(name: string, local: string, typeId = this.clinic.examId): void {
    const patientId = this.patientId(name);
    const { state } = this.clinic;
    let request = state.requests.find(
      (r) => r.patientId === patientId && r.typeId === typeId,
    );
    if (!request) {
      request = {
        id: state.newId(),
        patientId,
        typeId,
        createdAt: this.now().toISOString(),
        doneAt: null,
        tagIds: [],
        inClinic: true,
        paymentStatus: null,
      };
      state.requests.push(request);
    }
    state.book(request.id, this.clinic.calendarId, prague(local));
  }

  /** The clinic switches a request type on or off on its settings tab (ticket 13). */
  setEligible(type: "exam" | "consult", on: boolean): void {
    const id = type === "exam" ? this.clinic.examId : this.clinic.consultId;
    const others = this.config.eligibleTypeIds.filter((t) => t !== id);
    this.config.eligibleTypeIds = on ? [...others, id] : others;
    const name = type === "exam" ? "kontrolu" : "konzultaci";
    this.note(on ? `Klinika zapíná ${name}` : `Klinika vypíná ${name}`);
  }

  /** The clinic turns the stop switch on or off. */
  setStopped(stopped: boolean): void {
    this.config.stopped = stopped;
    this.note(stopped ? "Klinika zapíná vypínač" : "Klinika vypínač vypíná");
  }

  /** The next webhook of a patient's change gets lost, or arrives twice. */
  nextWebhook(fault: "drop" | "twice"): void {
    this.webhookFaults.push(fault);
  }

  /** The patient clicks on the page of their latest offer, as its server action does. */
  async click(name: string, choice: Choice): Promise<void> {
    const link = this.latestLink(name);
    const run = await chooseOnOffer(
      this.medevio.client,
      this.config,
      link,
      choice,
      SIM_LINK,
      () => this.now(),
    );
    this.clicks.push({
      patient: name,
      choice: choice.kind,
      outcome: run.outcome,
    });
    this.note(
      `${name} kliká „${CHOICE_LABEL[choice.kind]}“: ${OUTCOME_LABEL[run.outcome]}`,
    );
    if (run.freedReservationId) {
      this.note("Běh pro termín uvolněný přesunem");
      await offerFreedSlot(
        this.medevio.client,
        this.config,
        SIM_LINK,
        run.freedReservationId,
        this.now(),
      );
    }
  }

  /** The patient opens their latest offer's page. */
  async open(name: string): Promise<void> {
    const view = await readOfferPage(
      this.medevio.client,
      this.config,
      this.latestLink(name),
      this.now(),
    );
    this.views.push({ patient: name, view });
    this.note(
      `${name} otevírá odkaz: ${view.kind === "open" ? `nabídka, termínů ${view.slots.length}` : VIEW_LABEL[view.kind]}`,
    );
  }

  /** Runs every scheduled event and the sweeps up to this Prague time. */
  async run(untilLocal: string): Promise<void> {
    const until = Date.parse(prague(untilLocal));
    this.setupEnds = this.clinic.state.log.length;
    const firstSweep = Math.ceil(this.time / SWEEP_MS) * SWEEP_MS;
    for (let at = firstSweep; at <= until; at += SWEEP_MS)
      this.schedule(at, () => this.sweep());
    let events = 0;
    while (this.queue.length > 0) {
      this.queue.sort((a, b) => a.at - b.at || a.seq - b.seq);
      const next = this.queue[0] as Scheduled;
      if (next.at > until) break;
      this.queue.shift();
      if (++events > MAX_EVENTS)
        throw new Error("Too many events: the simulation loops");
      this.time = next.at;
      await next.run();
      this.deliverWebhooks();
    }
    this.time = until;
  }

  // Queries for a scenario's checks.

  patientId(name: string): string {
    const id = this.patients.get(name);
    if (!id) throw new Error(`No patient ${name}`);
    return id;
  }

  examRequest(name: string) {
    const patientId = this.patientId(name);
    const request = this.clinic.state.requests.find(
      (r) => r.patientId === patientId && r.typeId === this.clinic.examId,
    );
    if (!request) throw new Error(`${name} has no Kontrola`);
    return request;
  }

  examReservations(name: string) {
    const { id } = this.examRequest(name);
    return this.clinic.state.reservations.filter((r) => r.requestId === id);
  }

  /** The messages in all the patient's requests, oldest first. */
  thread(name: string) {
    const patientId = this.patientId(name);
    const { state } = this.clinic;
    return state.messages.filter(
      (m) => state.request(m.requestId).patientId === patientId,
    );
  }

  private latestLink(name: string) {
    const offer = this.thread(name).filter(isOffer).at(-1);
    const token = offer?.text.match(/\/nabidka\/(\S+)/)?.[1];
    const link = token && readOfferLink(token, SIM_LINK.secret, this.now());
    if (!link) throw new Error(`${name} has no offer link`);
    return link;
  }

  private schedule(at: number, run: () => Promise<void> | void) {
    this.queue.push({ at, seq: this.seq++, run });
  }

  private async sweep() {
    const run = await runOffers(
      this.medevio.client,
      this.config,
      SIM_LINK,
      { kind: "sweep" },
      this.now(),
    );
    const { sent, failed } = runSummary(run);
    if (sent || failed)
      this.note(`Kontrola podle rozvrhu: nabídek ${sent}, chyb ${failed}`);
  }

  /** Medevio delivers each webhook a few seconds after the change. */
  private deliverWebhooks() {
    const { state } = this.clinic;
    for (const body of state.webhooks.splice(0)) {
      const fault = body.data.changeType.endsWith("ByPatient")
        ? this.webhookFaults.shift()
        : undefined;
      if (fault === "drop") {
        this.note("Webhook se ztratil");
        continue;
      }
      const deliveries = fault === "twice" ? [0, 60_000] : [0];
      for (const delay of deliveries)
        this.schedule(this.time + WEBHOOK_DELAY_MS + delay, async () => {
          const delivery = readWebhook(body);
          if (!delivery.run) return;
          this.note(
            `Webhook: ${delivery.changeType === "reservationChangedByPatient" ? "pacient přesunul termín" : "pacient zrušil termín"}, běh začíná`,
          );
          await runOffers(
            this.medevio.client,
            this.config,
            SIM_LINK,
            delivery.trigger,
            this.now(),
          );
        });
    }
  }
}
