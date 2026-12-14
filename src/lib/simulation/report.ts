import "server-only";
import { EXTENSION_TAG_NAMES } from "../clinic-context.ts";
import { isDeclineMessage, isQueueMessage } from "../planner/marks.ts";
import { isOffer } from "../planner/offer-message.ts";
import { formatPragueDateTime, formatPragueSlot } from "../prague-time.ts";
import type { FakeEvent } from "./fake-state.ts";
import { offerSlotLabel } from "./scenario-helpers.ts";
import { World } from "./world.ts";

// A scenario played in the world and judged (ticket 12): the story, what the spec and the glossary
// expect, what happened, and whether they match. Expected outcomes come from the spec, never from
// today's behaviour; a mismatch is a finding for Pavel, not something the simulation fixes.

export type Check = { expected: string; actual: string; ok: boolean };

export type Scenario = {
  id: string;
  /** Czech, as the report shows it. */
  title: string;
  story: string;
  /** A mismatch already known and left for its ticket: it reads as a gap, not a pass. */
  knownGap?: KnownGap;
  /** The patients, and what happens when; `World.run` plays it to `until`. */
  play: (world: World) => void;
  until: string;
  checks: (world: World) => Check[];
};

/**
 * Why a scenario does not match yet: a part not built (its ticket says so), a bug found here (fixed
 * test first, separately, after Pavel sees it) or a gap in the spec (to its ticket).
 */
export type KnownGap = { kind: "not-built" | "bug" | "spec-gap"; text: string };

export const GAP_LABEL: Record<KnownGap["kind"], string> = {
  "not-built": "není postaveno",
  bug: "chyba",
  "spec-gap": "mezera ve spec",
};

export type Verdict = "match" | "mismatch" | "known-gap";

export const VERDICT_LABEL: Record<Verdict, string> = {
  match: "shoda",
  mismatch: "neshoda",
  "known-gap": "známá mezera",
};

export type ScenarioResult = {
  id: string;
  title: string;
  story: string;
  verdict: Verdict;
  knownGap?: KnownGap;
  checks: Check[];
  timeline: { at: string; text: string }[];
  error?: string;
};

export async function runScenario(scenario: Scenario): Promise<ScenarioResult> {
  const world = new World();
  const result = (verdict: Verdict, checks: Check[], error?: string) => ({
    id: scenario.id,
    title: scenario.title,
    story: scenario.story,
    verdict,
    ...(scenario.knownGap ? { knownGap: scenario.knownGap } : {}),
    checks,
    timeline: timeline(world),
    ...(error ? { error } : {}),
  });
  let checks: Check[];
  try {
    scenario.play(world);
    await world.run(scenario.until);
    checks = scenario.checks(world);
  } catch (error) {
    return result(
      "mismatch",
      [],
      error instanceof Error ? error.message : String(error),
    );
  }
  const matches = checks.every((check) => check.ok);
  return result(
    matches ? "match" : scenario.knownGap ? "known-gap" : "mismatch",
    checks,
  );
}

/** A check of a value against the spec's expectation, both shown as text. */
export function expectThat(
  expected: string,
  actual: unknown,
  wanted: unknown,
): Check {
  const show = (value: unknown) =>
    typeof value === "string" ? value : JSON.stringify(value);
  return {
    expected,
    actual: show(actual),
    ok: JSON.stringify(actual) === JSON.stringify(wanted),
  };
}

/** The clinic's changes and the world's notes in the order they happened, in Czech. */
function timeline(world: World) {
  const { log } = world.clinic.state;
  const lines: { at: string; text: string }[] = [];
  const notesBefore = (index: number) =>
    world.notes
      .filter((note) => note.afterEvent === index)
      .forEach((note) => {
        lines.push({ at: note.at, text: note.text });
      });
  for (let index = world.setupEnds; index < log.length; index++) {
    notesBefore(index);
    const text = describe(world, log[index] as FakeEvent);
    if (text) lines.push({ at: (log[index] as FakeEvent).at, text });
  }
  notesBefore(log.length);
  return lines.map(({ at, text }) => ({ at: formatPragueDateTime(at), text }));
}

function describe(world: World, event: FakeEvent): string | null {
  const { state } = world.clinic;
  const who = state.patientOf(state.request(event.requestId)).name;
  switch (event.kind) {
    case "message": {
      const { message } = event;
      const kind = isOffer(message)
        ? `nabídka ${offerSlotLabel(message.text)}`
        : isDeclineMessage(message)
          ? "potvrzení „Ponechat původní termín“"
          : isQueueMessage(message)
            ? "„Jste v pořadí“"
            : "zpráva";
      return `${who}: ${kind}${event.delivered ? "" : " (nedoručeno: pacient nemá kanál)"}`;
    }
    case "tags": {
      const names = (ids: string[], sign: string) =>
        ids.map((id) => `${sign}${tagName(world, id)}`);
      return `${who}: štítky ${[...names(event.add, "+"), ...names(event.remove, "−")].join(", ")}`;
    }
    case "resolve":
      return `${who}: požadavek znovu vyřízen`;
    case "move":
      return `${who}: přesun ${formatPragueSlot(event.from.start)} → ${formatPragueSlot(event.to.start)}`;
    case "refused":
      return `${who}: Medevio přesun odmítlo (${event.code})`;
    case "cancel":
      return `${who} ruší termín ${formatPragueSlot(event.reservation.start)}`;
    case "book":
      return `Recepce objednává: ${who} na ${formatPragueSlot(event.reservation.start)}`;
  }
}

function tagName(world: World, id: string): string {
  const key = Object.entries(world.clinic.tags).find(
    ([, tag]) => tag === id,
  )?.[0];
  return key
    ? EXTENSION_TAG_NAMES[key as keyof typeof EXTENSION_TAG_NAMES].replace(
        "Dřívější termín: ",
        "",
      )
    : id;
}
