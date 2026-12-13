// Seeds the test clinic (ticket 02): invented patients, an appointment to cancel, three later
// appointments of the eligible type, a tagged request without one and a follow-up of a type that
// is not eligible. Creates only what is missing, so it can run again after a demo.
// `pnpm seed` prints the plan; `pnpm seed --write` creates it. Never cancels anything.
import {
  findExtensionTags,
  readClinicContext,
} from "../src/lib/clinic-context.ts";
import {
  createMedevioClient,
  type MedevioClient,
  medevioConfigFromEnv,
} from "../src/lib/medevio/client.ts";
import {
  assertTestApi,
  findSeededPatients,
  inPrague,
  minLeadHours,
  readAvailableSlots,
  readRequests,
  toSeededRequest,
} from "../src/lib/seed/clinic.ts";
import {
  planSeed,
  type SeededRequest,
  type SeedRole,
  type SeedStep,
} from "../src/lib/seed/plan.ts";
import {
  SEED_PATIENTS,
  SEED_SOURCE,
  SEED_TYPES,
} from "../src/lib/seed/roster.ts";

const DAY = 24 * 60 * 60_000;
/** Slot search reaches as far as freed slots do (spec: 60 days). */
const SEARCH_DAYS = 60;

const patientName = (role: SeedRole) =>
  `${SEED_PATIENTS[role].name} ${SEED_PATIENTS[role].surname}`;

function describe(step: SeedStep): string {
  const who = `${step.role.padEnd(8)} ${patientName(step.role)}`;
  return step.kind === "book"
    ? `${who}: book ${step.typeId === SEED_TYPES.eligible ? "eligible" : "follow-up"} ${inPrague(step.slot.start)}`
    : `${who}: interest tag on ${step.requestId ? "the untagged" : "a new"} eligible request without an appointment`;
}

/** The approved e-mail for the contact patient; checked before anything is written. */
function contactEmail(missing: SeedRole[]): string | undefined {
  const role = missing.find((r) => SEED_PATIENTS[r].contact);
  if (!role) return undefined;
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
): Promise<string> {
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
  return created.id;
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
  // Two calls, not one: create takes no tags. A failed tag leaves the request for the next run.
  const requestId =
    step.requestId ??
    (
      await medevio.post<{ id: string }>("/patientRequests/create", {
        patientId,
        userECRFId: step.typeId,
        shouldSendNotification: false,
      })
    ).id;
  await medevio.patch(`/patientRequests/${requestId}`, {
    addTagIds: [step.tagId],
  });
}

try {
  const write = process.argv.includes("--write");
  const config = medevioConfigFromEnv();
  assertTestApi(config);
  const medevio = createMedevioClient(config);

  const context = await readClinicContext(medevio);
  const requestType = (id: string) => {
    const found = context.requestTypes.find((t) => t.id === id);
    if (!found) throw new Error(`The clinic has no request type ${id}`);
    return found;
  };
  const eligible = requestType(SEED_TYPES.eligible);
  const followUp = requestType(SEED_TYPES.followUp);
  const eligibleIds = (process.env.ELIGIBLE_REQUEST_TYPE_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  if (eligibleIds.length > 0 && !eligibleIds.includes(eligible.id)) {
    throw new Error(
      `ELIGIBLE_REQUEST_TYPE_IDS lacks ${eligible.name} ${eligible.id}`,
    );
  }
  if (eligibleIds.includes(followUp.id)) {
    throw new Error(`The follow-up type ${followUp.id} must not be eligible`);
  }
  const calendarId = eligible.calendarIds[0];
  if (!calendarId || !followUp.calendarIds.includes(calendarId)) {
    throw new Error(
      "The eligible and the follow-up type need one shared calendar",
    );
  }
  const interestTagId = findExtensionTags(context.tags).interest;

  const patients = await findSeededPatients(medevio);
  const existing: Partial<Record<SeedRole, SeededRequest[]>> = {};
  for (const [role, patientId] of Object.entries(patients) as [
    SeedRole,
    string,
  ][]) {
    const rows = await readRequests(medevio, patientId, [
      eligible.id,
      followUp.id,
    ]);
    existing[role] = rows.map(toSeededRequest);
  }

  const now = new Date();
  const until = new Date(now.getTime() + SEARCH_DAYS * DAY);
  const [eligibleSlots, followUpSlots] = await Promise.all([
    readAvailableSlots(medevio, eligible.id, calendarId, now, until),
    readAvailableSlots(medevio, followUp.id, calendarId, now, until),
  ]);
  const plan = planSeed({
    now,
    eligibleTypeId: eligible.id,
    followUpTypeId: followUp.id,
    interestTagId,
    minLeadHours: minLeadHours(),
    existing,
    eligibleSlots,
    followUpSlots,
  });

  const roles = Object.keys(SEED_PATIENTS) as SeedRole[];
  const missing = roles.filter((role) => !patients[role]);
  console.log(
    `Seeded patients in the clinic: ${roles.length - missing.length}/${roles.length}`,
  );
  for (const role of missing) console.log(`  import ${patientName(role)}`);
  console.log(
    `Appointment to cancel (freed slot): ${inPrague(plan.freedStart)}`,
  );
  console.log(plan.steps.length ? "Steps:" : "Nothing to create.");
  for (const step of plan.steps) console.log(`  ${describe(step)}`);

  if (!write) {
    if (missing.length || plan.steps.length)
      console.log("\nDry run. Create it with: pnpm seed --write");
  } else {
    const email = contactEmail(missing);
    for (const role of missing) {
      patients[role] = await importPatient(
        medevio,
        config.clinicSlug,
        role,
        email,
      );
      console.log(`Imported ${patientName(role)}`);
    }
    for (const step of plan.steps) {
      await applyStep(medevio, patients[step.role] as string, step);
      console.log(`Done: ${describe(step)}`);
    }
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
