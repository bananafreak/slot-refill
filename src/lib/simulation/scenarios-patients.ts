import "server-only";
import { expectThat, type Scenario } from "./report.ts";
import {
  accept,
  appointments,
  offeredSlot,
  outcome,
  slot,
} from "./scenario-helpers.ts";

// A patient with an open offer changes their own appointment meanwhile (ticket 12); the clinic
// switches the offer's type off meanwhile (ticket 13).

const ownChange: Scenario = {
  id: "sam-zrusi-nebo-presune",
  title: "Pacient s otevřenou nabídkou si sám zruší nebo přesune termín",
  story:
    "Na Evin termín dostanou nabídku Petr, Jana a Karel. Petr pak v aplikaci svůj termín zruší a Jana si ho sama posune o den. Oba potom kliknou „Chci tento termín“; nakonec klikne i Karel.",
  play: (w) => {
    w.patient("Eva Ukázková", { exams: ["2027-01-12T09:00"] });
    w.patient("Petr Ukázkový", { exams: ["2027-02-02T09:00"] });
    w.patient("Jana Ukázková", { exams: ["2027-01-26T09:00"] });
    w.patient("Karel Ukázkový", { exams: ["2027-01-20T09:00"] });
    w.at("2027-01-04T08:30", () => w.cancel("Eva", "2027-01-12T09:00"));
    w.at("2027-01-04T09:00", () => w.cancel("Petr", "2027-02-02T09:00"));
    w.at("2027-01-04T09:10", () =>
      w.moveOwn("Jana", "2027-01-26T09:00", "2027-01-27T09:00"),
    );
    w.at("2027-01-04T09:30", () => w.click("Petr", accept("2027-01-12T09:00")));
    w.at("2027-01-04T09:40", () => w.click("Jana", accept("2027-01-12T09:00")));
    w.at("2027-01-04T10:00", () =>
      w.click("Karel", accept("2027-01-12T09:00")),
    );
  },
  until: "2027-01-04T12:00",
  checks: (w) => [
    expectThat(
      "Petrovo „Chci tento termín“ po zrušení vlastního termínu nic nepřesune",
      [outcome(w, "Petr", "accept"), appointments(w, "Petr")],
      ["gone", []],
    ),
    expectThat(
      "Janin odkaz platí pro termín, který už nemá: nic se nepřesune, zůstane jí nový",
      [outcome(w, "Jana", "accept"), appointments(w, "Jana")],
      ["gone", [slot("2027-01-27T09:00")]],
    ),
    expectThat(
      `Termín ${slot("2027-01-12T09:00")} vezme Karel`,
      appointments(w, "Karel"),
      [slot("2027-01-12T09:00")],
    ),
    expectThat(
      `Janin starý termín ${slot("2027-01-26T09:00")} nedostane ona sama ani nikdo s dřívějším termínem`,
      offeredSlot(w, ["Jana", "Karel"], "2027-01-26T09:00"),
      [],
    ),
  ],
};

const typeSwitchedOff: Scenario = {
  id: "typ-vypnuty-behem-nabidky",
  title: "Klinika vypne typ, na který už běží nabídka",
  story:
    "Na Evin termín dostanou nabídku Petr, Karel a Ivana. Klinika pak kontrolu vypne. Petr klikne „Chci tento termín“; potom Ivana svůj termín zruší.",
  play: (w) => {
    w.patient("Eva Ukázková", { exams: ["2027-01-12T09:00"] });
    w.patient("Petr Ukázkový", { exams: ["2027-02-02T09:00"] });
    w.patient("Karel Ukázkový", { exams: ["2027-01-20T09:00"] });
    w.patient("Ivana Ukázková", { exams: ["2027-01-14T09:00"] });
    w.at("2027-01-04T08:30", () => w.cancel("Eva", "2027-01-12T09:00"));
    w.at("2027-01-04T09:00", () => w.setEligible("exam", false));
    w.at("2027-01-04T09:30", () => w.click("Petr", accept("2027-01-12T09:00")));
    w.at("2027-01-04T10:00", () => w.cancel("Ivana", "2027-01-14T09:00"));
  },
  until: "2027-01-04T12:00",
  checks: (w) => [
    expectThat(
      "Nabídka odeslaná před vypnutím platí: Petr se přesune",
      [outcome(w, "Petr", "accept"), appointments(w, "Petr")],
      ["moved", [slot("2027-01-12T09:00")]],
    ),
    expectThat(
      `Ivanin termín ${slot("2027-01-14T09:00")} po vypnutí nikdo nedostane`,
      offeredSlot(w, ["Karel"], "2027-01-14T09:00"),
      [],
    ),
  ],
};

export const PATIENT_SCENARIOS: Scenario[] = [ownChange, typeSwitchedOff];
