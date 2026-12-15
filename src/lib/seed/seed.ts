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
import { planSeed, ROLE_TYPE, type SeedRole, type SeedStep } from "./plan.ts";
import { SEED_PATIENTS, SEED_SOURCE } from "./roster.ts";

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
      setup.workTypeId,
      setup.drivingTypeId,
      setup.healthTypeId,
      setup.schoolTypeId,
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
  const who = `${step.role.padEnd(9)} ${patientName(step.role)}`;
  return step.kind === "book"
    ? `${who}: book ${ROLE_TYPE[step.role]} ${inPrague(step.slot.start)}`
    : `${who}: eligible request without an appointment, interest tag`;
}

async function importPatient(
  medevio: MedevioClient,
  clinicSlug: string,
  role: SeedRole,
): Promise<SeededPatient> {
  const { externalId, ...patient } = SEED_PATIENTS[role];
  const created = await medevio.post<{ id: string }>("/patients/import", {
    clinicSlug,
    ...patient,
    note: "",
    email: null,
    phone: null,
    operation: "ONLY_CREATE",
    externalId,
    externalIdSource: SEED_SOURCE,
  });
  return { id: created.id };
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
async function planNow(medevio: MedevioClient) {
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
  const slots = (typeId: string) =>
    readAvailableSlots(medevio, typeId, setup.calendarId, now, until);
  const [
    eligibleSlots,
    workSlots,
    drivingSlots,
    healthSlots,
    schoolSlots,
    followUpSlots,
    freedInPlay,
  ] = await Promise.all([
    slots(setup.eligibleTypeId),
    slots(setup.workTypeId),
    slots(setup.drivingTypeId),
    slots(setup.healthTypeId),
    slots(setup.schoolTypeId),
    slots(setup.followUpTypeId),
    readCancelledTimes(medevio, setup.calendarId, now, until),
  ]);
  const plan = planSeed({
    now,
    eligibleTypeId: setup.eligibleTypeId,
    workTypeId: setup.workTypeId,
    drivingTypeId: setup.drivingTypeId,
    healthTypeId: setup.healthTypeId,
    schoolTypeId: setup.schoolTypeId,
    followUpTypeId: setup.followUpTypeId,
    interestTagId: setup.interestTagId,
    minLeadHours: minLeadHours(),
    existing,
    eligibleSlots,
    workSlots,
    drivingSlots,
    healthSlots,
    schoolSlots,
    followUpSlots,
    freedInPlay,
  });
  return { setup, state, plan };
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
  for (const role of missing) {
    state.patients[role] = await importPatient(
      medevio,
      config.clinicSlug,
      role,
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
