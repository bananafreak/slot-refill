import "server-only";
import type { MedevioClient, MedevioConfig } from "../medevio/client.ts";
import {
  findSeededPatients,
  inPrague,
  minLeadHours,
  type RequestRow,
  readAvailableSlots,
  readCancelledTimes,
  readRequests,
  readSetup,
  type SeededPatient,
  type Setup,
  toSeededRequest,
} from "./clinic.ts";
import { planSeed, type SeedRole, type SeedStep } from "./plan.ts";
import { SEED_PATIENTS, SEED_SOURCE, SEED_TYPES } from "./roster.ts";

// The seed run (ticket 02): reads the test clinic, plans what is missing, and with `write`
// creates it. Prints the plan and the roster's state, from which a cycle's candidates are counted
// until ticket 04's dry run exists. Never cancels or deletes anything.

const DAY = 24 * 60 * 60_000;
/** Slot search reaches as far as freed slots do (spec: 60 days). */
const SEARCH_DAYS = 60;

const ROLES = Object.keys(SEED_PATIENTS) as SeedRole[];

const patientName = (role: SeedRole) =>
  `${SEED_PATIENTS[role].name} ${SEED_PATIENTS[role].surname}`;

type RosterState = {
  patients: Partial<Record<SeedRole, SeededPatient>>;
  requests: Partial<Record<SeedRole, RequestRow[]>>;
};

async function readRoster(
  medevio: MedevioClient,
  setup: Setup,
): Promise<RosterState> {
  const patients = await findSeededPatients(medevio);
  const requests: RosterState["requests"] = {};
  for (const role of ROLES) {
    const patient = patients[role];
    if (!patient) continue;
    requests[role] = await readRequests(medevio, patient.id, [
      setup.eligibleTypeId,
      setup.followUpTypeId,
    ]);
  }
  return { patients, requests };
}

/** Each roster patient's active appointments from now on and tags: what a cycle offers to. */
function printRoster(state: RosterState) {
  const now = Date.now();
  console.table(
    ROLES.map((role) => {
      const rows = state.requests[role] ?? [];
      return {
        role,
        patient: patientName(role),
        appointments: rows
          .flatMap((row) => row.reservations)
          .filter((r) => !r.canceledAt && Date.parse(r.start) >= now)
          .map((r) => inPrague(r.start))
          .join(", "),
        tags: [
          ...new Set(rows.flatMap((row) => row.tags.map((t) => t.name))),
        ].join(", "),
        inClinic: state.patients[role] ? "yes" : "no",
      };
    }),
  );
}

function describe(step: SeedStep): string {
  const who = `${step.role.padEnd(8)} ${patientName(step.role)}`;
  return step.kind === "book"
    ? `${who}: book ${step.typeId === SEED_TYPES.eligible ? "eligible" : "follow-up"} ${inPrague(step.slot.start)}`
    : `${who}: eligible request without an appointment, interest tag`;
}

/**
 * The approved e-mail for the contact patient, checked before anything is written. Only one
 * seeded patient may ever carry it (CLAUDE.md rule 4), so an e-mail already on another one stops
 * the seed: that is a roster from before the contact moved, and wants a reset.
 */
function contactEmail(
  state: RosterState,
  missing: SeedRole[],
): string | undefined {
  const role = missing.find((r) => SEED_PATIENTS[r].contact);
  if (!role) return undefined;
  const holder = ROLES.find((r) => state.patients[r]?.hasEmail);
  if (holder) {
    throw new Error(
      `The seeded ${holder} patient (external id "${SEED_PATIENTS[holder].externalId}") already has an e-mail, so ${patientName(role)} cannot get one: reset the clinic (pnpm seed:reset)`,
    );
  }
  const email = process.env.SEED_CONTACT_EMAIL;
  if (!email) {
    throw new Error(
      `Set SEED_CONTACT_EMAIL in .env.local: ${patientName(role)} is the patient with an approved e-mail`,
    );
  }
  return email;
}

async function importPatient(
  medevio: MedevioClient,
  clinicSlug: string,
  role: SeedRole,
  email: string | undefined,
): Promise<SeededPatient> {
  const { contact, externalId, ...patient } = SEED_PATIENTS[role];
  const created = await medevio.post<{ id: string }>("/patients/import", {
    clinicSlug,
    ...patient,
    note: "",
    email: contact ? email : null,
    phone: null,
    operation: "ONLY_CREATE",
    externalId,
    externalIdSource: SEED_SOURCE,
  });
  return { id: created.id, hasEmail: Boolean(contact && email) };
}

async function applyStep(
  medevio: MedevioClient,
  patientId: string,
  step: SeedStep,
) {
  if (step.kind === "book") {
    const { start, end, calendarId, windowId } = step.slot;
    await medevio.post("/patientRequests/create", {
      patientId,
      userECRFId: step.typeId,
      timeSlotInput: {
        start,
        end,
        calendarId,
        ...(windowId ? { windowId } : {}),
      },
      shouldSendNotification: false,
      rejectOverlap: true,
      dueDate: start,
    });
    return;
  }
  // Create takes no tags, so two calls; a request left untagged needs a reset.
  const request = await medevio.post<{ id: string }>(
    "/patientRequests/create",
    {
      patientId,
      userECRFId: step.typeId,
      shouldSendNotification: false,
    },
  );
  await medevio.patch(`/patientRequests/${request.id}`, {
    addTagIds: [step.tagId],
  });
}

/** What the seed would create now: read the clinic and plan (ticket 02). */
async function planNow(medevio: MedevioClient, cycleOnly = false) {
  const setup = await readSetup(medevio);
  const state = await readRoster(medevio, setup);
  const existing = Object.fromEntries(
    Object.entries(state.requests).map(([role, rows]) => [
      role,
      rows.map(toSeededRequest),
    ]),
  );
  const now = new Date();
  const until = new Date(now.getTime() + SEARCH_DAYS * DAY);
  const [eligibleSlots, followUpSlots, freedInPlay] = await Promise.all([
    readAvailableSlots(
      medevio,
      setup.eligibleTypeId,
      setup.calendarId,
      now,
      until,
    ),
    readAvailableSlots(
      medevio,
      setup.followUpTypeId,
      setup.calendarId,
      now,
      until,
    ),
    readCancelledTimes(medevio, setup.calendarId, now, until),
  ]);
  const plan = planSeed({
    now,
    eligibleTypeId: setup.eligibleTypeId,
    followUpTypeId: setup.followUpTypeId,
    interestTagId: setup.interestTagId,
    minLeadHours: minLeadHours(),
    existing,
    eligibleSlots,
    followUpSlots,
    freedInPlay,
    cycleOnly,
  });
  return { setup, state, plan };
}

/**
 * The next demo cycle (ticket 10): books the appointment to cancel when the patient who cancels
 * has none, and nothing else. Returns its start, or null when that patient is not in the clinic
 * and the full seed has to run.
 */
export async function bookNextToCancel(
  medevio: MedevioClient,
): Promise<{ start: string; booked: boolean } | null> {
  const { state, plan } = await planNow(medevio, true);
  const patient = state.patients.freed;
  if (!patient) return null;
  for (const step of plan.steps) await applyStep(medevio, patient.id, step);
  return { start: plan.freedStart, booked: plan.steps.length > 0 };
}

export async function runSeed(
  medevio: MedevioClient,
  config: MedevioConfig,
  { write }: { write: boolean },
): Promise<void> {
  const { setup, state, plan } = await planNow(medevio);

  const missing = ROLES.filter((role) => !state.patients[role]);
  console.log(
    `Seeded patients in the clinic: ${ROLES.length - missing.length}/${ROLES.length}`,
  );
  for (const role of missing) console.log(`  import ${patientName(role)}`);
  console.log(
    `Appointment to cancel (freed slot): ${inPrague(plan.freedStart)}`,
  );
  console.log(plan.steps.length ? "Steps:" : "Nothing to create.");
  for (const step of plan.steps) console.log(`  ${describe(step)}`);

  if (!write) {
    printRoster(state);
    if (missing.length || plan.steps.length) {
      console.log("Dry run. Create it with: pnpm seed --write");
    }
    return;
  }
  const email = contactEmail(state, missing);
  for (const role of missing) {
    state.patients[role] = await importPatient(
      medevio,
      config.clinicSlug,
      role,
      email,
    );
    console.log(`Imported ${patientName(role)}`);
  }
  for (const step of plan.steps) {
    const patient = state.patients[step.role];
    if (!patient) throw new Error(`No patient for ${step.role}`);
    await applyStep(medevio, patient.id, step);
    console.log(`Done: ${describe(step)}`);
  }
  printRoster(await readRoster(medevio, setup));
}
