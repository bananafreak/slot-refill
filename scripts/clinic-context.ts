// Checks the clinic API key and prints the ids the extension is configured with: calendars,
// request types (userECRFId, for ELIGIBLE_REQUEST_TYPE_IDS) and the three extension tags.
// Read-only. Run with `pnpm clinic-context` (reads .env.local).
import {
  findExtensionTags,
  readClinicContext,
} from "../src/lib/clinic-context.ts";
import {
  createMedevioClient,
  medevioConfigFromEnv,
} from "../src/lib/medevio/client.ts";

try {
  const config = medevioConfigFromEnv();
  const medevio = createMedevioClient(config);
  const user = await medevio.me();
  console.log(`Key works (user ${user.id}) on ${config.baseUrl}`);

  const { calendars, requestTypes, tags } = await readClinicContext(medevio);

  console.log("\nCalendars");
  console.table(
    calendars.map((c) => ({
      id: c.id,
      name: c.name,
      doctor: c.userId ?? "shared",
      deleted: c.deletedAt ?? "",
    })),
  );

  console.log("\nRequest types (id = userECRFId)");
  console.table(
    requestTypes.map((t) => ({
      id: t.id,
      name: t.name,
      minutes: t.reservationLength,
      reservation: t.requiresReservation,
      calendars: t.calendarIds.length,
    })),
  );

  console.log("\nRequest tags");
  console.table(tags.map((t) => ({ id: t.id, name: t.name })));

  console.log("\nExtension tags");
  console.table(findExtensionTags(tags));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
