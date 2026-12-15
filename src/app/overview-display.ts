import type { Numbers } from "@/lib/overview/numbers";
import type {
  Overview,
  SlotResult,
  SlotRow,
  TraceStep,
} from "@/lib/overview/overview";
import { formatPragueDateTime, formatPragueSlot } from "@/lib/prague-time";

// The overview as the clinic reads it: Czech copy and Prague times, formatted on the server. The
// browser gets these strings and nothing else (no ids, no patient ids).

export type StepDisplay = {
  time: string;
  patient: string | null;
  what: string;
};

export type RowDisplay = {
  key: string;
  slot: string;
  calendar: string;
  freedBy: string;
  offered: number;
  result: string;
  /** The result is still open: the row reads as running. */
  open: boolean;
  late: number;
  steps: StepDisplay[];
};

export type Tile = { label: string; value: string; note?: string };

export type OverviewDisplay = {
  value: Tile[];
  burden: Tile[];
  rows: RowDisplay[];
};

export function displayOverview(
  overview: Overview,
  calendarName: (id: string) => string,
): OverviewDisplay {
  return {
    ...tiles(overview.numbers),
    rows: displayRows(overview.slots, calendarName),
  };
}

/** The rows alone, for the live demo's steps pane (ticket 10). */
export const displayRows = (
  rows: SlotRow[],
  calendarName: (id: string) => string,
): RowDisplay[] =>
  rows.map((row, index) => displayRow(row, index, calendarName));

function tiles(n: Numbers): Pick<OverviewDisplay, "value" | "burden"> {
  const share = n.freed ? Math.round((n.refilled / n.freed) * 100) : null;
  return {
    value: [
      {
        label: "Volné místo posunuto",
        value:
          n.pushedOutDays === null
            ? "–"
            : `o ${decimal(n.pushedOutDays)} ${plural(Math.ceil(n.pushedOutDays), "den", "dny", "dní")}`,
        note: pushedOutNote(n),
      },
      {
        label: "Znovu obsazeno",
        value: share === null ? "–" : `${share} %`,
        note: `${n.refilled} z ${n.freed} uvolněných`,
      },
      {
        label: "Od uvolnění k obsazení",
        value:
          n.averageRefillMinutes === null
            ? "–"
            : duration(n.averageRefillMinutes),
        note: "průměrně",
      },
      {
        label: "Pacienti dřív",
        value: String(n.moved),
        note: `o ${decimal(n.daysGained)} ${plural(Math.ceil(n.daysGained), "den", "dny", "dní")} dřív celkem`,
      },
    ],
    burden: [
      {
        label: "Zpráv na přesun",
        value: n.messagesPerMove === null ? "–" : decimal(n.messagesPerMove),
        note: `${n.messages} ${plural(n.messages, "zpráva", "zprávy", "zpráv")} celkem`,
      },
      { label: "Pozdní potvrzení", value: String(n.late) },
      { label: "Odhlášení z nabídek", value: String(n.optOuts) },
    ],
  };
}

/** What the push means, or which chains' last freed slot still waits (glossary: Pushed-out time). */
function pushedOutNote(n: Numbers): string {
  const span = "od zrušeného termínu k poslednímu uvolněnému";
  if (n.pushedOutDays === null) return span;
  if (!n.chainsAwaiting) return `průměrně, ${span}`;
  const k = n.chainsAwaiting;
  return `průměrně · ${k} ${plural(k, "poslední termín čeká", "poslední termíny čekají", "posledních termínů čeká")} na obsazení`;
}

function displayRow(
  row: SlotRow,
  index: number,
  calendarName: (id: string) => string,
): RowDisplay {
  const who = row.freedBy.patient ?? "pacient";
  return {
    // The row's place, not the calendar id: no ids reach the browser.
    key: `slot-${index}`,
    slot: formatPragueSlot(row.start),
    calendar: calendarName(row.calendarId),
    freedBy:
      row.freedBy.kind === "cancel" ? `zrušení · ${who}` : `přesun · ${who}`,
    offered: row.offered,
    result: resultText(row.result, row.offered),
    open: row.result.kind === "open",
    late: row.late,
    steps: row.steps.map(displayStep),
  };
}

function resultText(result: SlotResult, offered: number): string {
  switch (result.kind) {
    case "moved":
      return `${result.patient ?? "pacient"} za ${duration(result.afterMinutes)}`;
    case "refilled":
      return `obsazeno jinak${result.patient ? ` (${result.patient})` : ""} za ${duration(result.afterMinutes)}`;
    case "open":
      // Freed by a move and not offered yet: the next run takes it up.
      return offered ? "nabízí se" : "bez nabídky";
    case "passed":
      return "propadl";
  }
}

const STEP_TEXT: Record<Exclude<TraceStep["kind"], "moved">, string> = {
  cancelled: "zrušení termínu",
  "freed-by-move": "uvolněno přesunem na dřívější termín",
  offered: "nabídka odeslána",
  declined: "Ponechat původní termín",
  late: "pozdní potvrzení, zařazení do pořadí",
  queued: "zařazení do pořadí z prošlého odkazu",
  "opted-out": "Neposílat: žádné další nabídky",
  refilled: "obsazeno jinak (recepce nebo aplikace)",
};

function displayStep(step: TraceStep): StepDisplay {
  return {
    time: step.at ? formatPragueDateTime(step.at) : "",
    patient: step.patient,
    what:
      step.kind === "moved"
        ? `přesun sem z ${formatPragueDateTime(step.from ?? "")}`
        : STEP_TEXT[step.kind],
  };
}

/** "45 min", "1 h 15 min", "2 d 3 h". */
function duration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    const rest = minutes % 60;
    return rest ? `${hours} h ${rest} min` : `${hours} h`;
  }
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  return rest ? `${days} d ${rest} h` : `${days} d`;
}

const decimal = (n: number) =>
  (Math.round(n * 10) / 10).toLocaleString("cs-CZ");

function plural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return one;
  return n >= 2 && n <= 4 ? few : many;
}
