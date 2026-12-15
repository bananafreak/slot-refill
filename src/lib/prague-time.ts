// Time as the clinic reads it: Europe/Prague wall clock, daylight saving included. Instants stay
// UTC (`Date`); only calendar steps (days, months), local input and display go through Prague.

const ZONE = "Europe/Prague";

const partsFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
});

type WallClock = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

function wallClock(instant: Date): WallClock {
  const parts = Object.fromEntries(
    partsFormat
      .formatToParts(instant)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, Number(part.value)]),
  );
  return parts as WallClock;
}

/** Prague's offset from UTC at this instant, in milliseconds. */
function offsetAt(instant: number): number {
  const c = wallClock(new Date(instant));
  const asUtc = Date.UTC(
    c.year,
    c.month - 1,
    c.day,
    c.hour,
    c.minute,
    c.second,
  );
  return asUtc - Math.floor(instant / 1000) * 1000;
}

/**
 * The instant a Prague wall clock shows these fields. A time the spring change skips resolves an
 * hour later; one the autumn change repeats resolves to its first (summer-time) occurrence.
 */
function fromWallClock(c: WallClock): Date {
  const asUtc = Date.UTC(
    c.year,
    c.month - 1,
    c.day,
    c.hour,
    c.minute,
    c.second,
  );
  const first = asUtc - offsetAt(asUtc);
  const settled = asUtc - offsetAt(first);
  const earlier = asUtc - offsetAt(settled - 60 * 60_000);
  return new Date(offsetAt(earlier) === asUtc - earlier ? earlier : settled);
}

/**
 * Days or months later on the Prague calendar, at the same wall-clock time. A month step ends on
 * the month's last day when the day does not exist there (31 August + 6 months is 29 February).
 */
export function addPragueCalendar(
  instant: Date,
  step: { days?: number; months?: number },
): Date {
  const c = wallClock(instant);
  const monthIndex = c.month - 1 + (step.months ?? 0);
  const lastDay = new Date(Date.UTC(c.year, monthIndex + 1, 0)).getUTCDate();
  const shifted = new Date(
    Date.UTC(c.year, monthIndex, Math.min(c.day, lastDay) + (step.days ?? 0)),
  );
  return fromWallClock({
    ...c,
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  });
}

const LOCAL = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/;

/**
 * An ISO 8601 time; without an offset it is Prague wall clock (`2026-12-13` is Prague midnight).
 * Returns null for anything else.
 */
export function parsePragueTime(text: string): Date | null {
  const local = LOCAL.exec(text.trim());
  if (local) {
    const [, year, month, day, hour, minute, second] = local.map(Number);
    const fields: WallClock = {
      year: year as number,
      month: month as number,
      day: day as number,
      hour: hour || 0,
      minute: minute || 0,
      second: second || 0,
    };
    // Date.UTC rolls 13/45 over into another date; a real date comes back unchanged.
    const check = new Date(Date.UTC(fields.year, fields.month - 1, fields.day));
    const real =
      check.getUTCMonth() === fields.month - 1 &&
      check.getUTCDate() === fields.day &&
      fields.hour < 24 &&
      fields.minute < 60 &&
      fields.second < 60;
    return real ? fromWallClock(fields) : null;
  }
  if (!/^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:?\d{2})$/.test(text.trim()))
    return null;
  const instant = new Date(text);
  return Number.isNaN(instant.getTime()) ? null : instant;
}

/** "22. 12. 2026 9:00": a fixed shape, so our notes can be matched again when read back. */
export function formatPragueDateTime(iso: string): string {
  const c = wallClock(new Date(iso));
  return `${c.day}. ${c.month}. ${c.year} ${c.hour}:${String(c.minute).padStart(2, "0")}`;
}

const WEEKDAYS = ["ne", "po", "út", "st", "čt", "pá", "so"];

/** "čt 17. 12. v 9:00": a slot as a patient reads it; the offer is matched again by it. */
export function formatPragueSlot(iso: string): string {
  return `${formatPragueWeekday(iso)} v ${formatPragueTime(iso)}`;
}

/** "čt 17. 12.": a day with its weekday, for a calendar's day heading. */
export function formatPragueWeekday(iso: string): string {
  const c = wallClock(new Date(iso));
  const weekday =
    WEEKDAYS[new Date(Date.UTC(c.year, c.month - 1, c.day)).getUTCDay()];
  return `${weekday} ${c.day}. ${c.month}.`;
}

/** "9:00": the time of day alone. */
export function formatPragueTime(iso: string): string {
  const c = wallClock(new Date(iso));
  return `${c.hour}:${String(c.minute).padStart(2, "0")}`;
}

/** "13. 12. 2026": a day with the year, no time. */
export function formatPragueDate(iso: string): string {
  const c = wallClock(new Date(iso));
  return `${c.day}. ${c.month}. ${c.year}`;
}

/** "8. 1.": a day without the year, as in a short message. */
export function formatPragueDay(iso: string): string {
  const c = wallClock(new Date(iso));
  return `${c.day}. ${c.month}.`;
}
