import "server-only";
import { prague } from "./clinic.ts";
import { expectThat, type Scenario } from "./report.ts";
import {
  accept,
  appointments,
  clinicMoves,
  hasTag,
  isDone,
  offered,
  offeredSlot,
  outcome,
  pageSlots,
  slot,
} from "./scenario-helpers.ts";
import type { World } from "./world.ts";

// Who gets an offer and when (ticket 12): the next wave, two freed slots for one patient, the
// queue, a done request, a patient without a channel, the stop switch.

const SIX_PATIENTS = [
  ["Lucie Ukázková", "2027-01-26T09:00"],
  ["Karel Ukázkový", "2027-01-25T09:00"],
  ["Jana Ukázková", "2027-01-22T09:00"],
  ["Marta Ukázková", "2027-01-21T09:00"],
  ["Ondřej Ukázkový", "2027-01-20T09:00"],
  ["Petr Ukázkový", "2027-01-19T09:00"],
] as const;
const SIX = SIX_PATIENTS.map(([name]) => name.split(" ")[0] as string);

/** Eva's cancellation and six patients with later appointments, latest first as listed. */
function sixCandidates(w: World) {
  w.patient("Eva Ukázková", { exams: ["2027-01-12T09:00"] });
  for (const [name, start] of SIX_PATIENTS) w.patient(name, { exams: [start] });
  w.at("2027-01-04T08:30", () => w.cancel("Eva", "2027-01-12T09:00"));
}

/** Who had our offer of Eva's slot by this Prague time. */
const offeredBy = (w: World, local: string) =>
  SIX.filter((name) =>
    w
      .thread(name)
      .some(
        (m) =>
          m.text.includes(slot("2027-01-12T09:00")) &&
          Date.parse(m.createdAt) <= Date.parse(prague(local)),
      ),
  );

const NEXT_WAVE = {
  kind: "not-built",
  text: "Další vlna po hodině nebo polovině času do termínu je druhé kolo ticketu 05.",
} as const;

const nobodyAnswers: Scenario = {
  id: "nikdo-neodpovi",
  title: "Nikdo z první vlny neodpoví",
  story:
    "Eva ruší kontrolu za týden. Nabídku dostanou tři pacienti s nejpozdějším termínem a nikdo nereaguje. Další vlna má jít po hodině (spec, příběh 29).",
  knownGap: NEXT_WAVE,
  play: sixCandidates,
  until: "2027-01-04T12:00",
  checks: (w) => [
    expectThat(
      "V 8:30 dostanou nabídku tři s nejpozdějším termínem",
      offeredBy(w, "2027-01-04T08:31"),
      ["Lucie", "Karel", "Jana"],
    ),
    expectThat(
      "V 9:30 dostanou nabídku další tři",
      offeredBy(w, "2027-01-04T09:31"),
      SIX,
    ),
  ],
};

const everyoneDeclines: Scenario = {
  id: "vsichni-odmitnou",
  title: "Všichni z první vlny odmítnou",
  story:
    "Eva ruší kontrolu za týden. Všichni tři z první vlny v 9:00 kliknou „Nechci“. Další vlna má jít nejpozději po hodině od první (spec, příběh 29).",
  knownGap: NEXT_WAVE,
  play: (w) => {
    sixCandidates(w);
    for (const name of ["Lucie", "Karel", "Jana"])
      w.at("2027-01-04T09:00", () => w.click(name, { kind: "decline" }));
  },
  until: "2027-01-04T12:00",
  checks: (w) => [
    expectThat(
      "Do 9:30 dostanou nabídku další tři",
      offeredBy(w, "2027-01-04T09:31"),
      SIX,
    ),
  ],
};

const twoSlotsOnePatient: Scenario = {
  id: "dva-terminy-jeden-pacient",
  title: "Jednomu pacientovi sedí dva uvolněné termíny",
  story:
    "Ve stejnou chvíli Eva ruší kontrolu ve čtvrtek a Marek v úterý. Petrovi s pozdějším termínem sedí oba; webhook za Evu přijde první.",
  knownGap: {
    kind: "bug",
    text: "Markův termín ohlášený webhookem nedostal nikdo, protože jediný kandidát už měl otevřenou nabídku. Pak se neukáže ani na Petrově stránce, ani ho nevezme kontrola podle rozvrhu (bere jen termíny už nabídnuté nebo uvolněné naším přesunem), takže propadne. Spec, příběh 35: odkaz ukazuje každý uvolněný termín, který pacientovi právě sedí.",
  },
  play: (w) => {
    w.patient("Eva Ukázková", { exams: ["2027-01-14T09:00"] });
    w.patient("Marek Ukázkový", { exams: ["2027-01-12T10:00"] });
    w.patient("Petr Ukázkový", { exams: ["2027-01-26T09:00"] });
    w.at("2027-01-04T08:30", () => {
      w.cancel("Eva", "2027-01-14T09:00");
      w.cancel("Marek", "2027-01-12T10:00");
    });
    w.at("2027-01-04T09:00", () => w.open("Petr"));
  },
  until: "2027-01-04T12:00",
  checks: (w) => [
    expectThat(
      "Petr dostane jedinou nabídku, na bližší termín",
      offered(w, "Petr"),
      [slot("2027-01-12T10:00")],
    ),
    expectThat("Na stránce nabídky vidí oba termíny", pageSlots(w, "Petr"), [
      slot("2027-01-12T10:00"),
      slot("2027-01-14T09:00"),
    ]),
  ],
};

const queuedFirst: Scenario = {
  id: "v-poradi-prvni",
  title: "Pacient v pořadí a další uvolněný termín",
  story:
    "Karel má štítek „chce“ od kliniky, ale nejbližší termín ze všech. Eva ruší kontrolu; Lucie, Marta, Ondřej a Jana mají pozdější termíny bez štítku.",
  play: (w) => {
    w.patient("Eva Ukázková", { exams: ["2027-01-12T09:00"] });
    w.patient("Karel Ukázkový", {
      exams: ["2027-01-20T09:00"],
      tags: ["interest"],
    });
    w.patient("Lucie Ukázková", { exams: ["2027-01-26T09:00"] });
    w.patient("Marta Ukázková", { exams: ["2027-01-27T09:00"] });
    w.patient("Ondřej Ukázkový", { exams: ["2027-01-28T09:00"] });
    w.patient("Jana Ukázková", { exams: ["2027-01-29T09:00"] });
    w.at("2027-01-04T08:30", () => w.cancel("Eva", "2027-01-12T09:00"));
  },
  until: "2027-01-04T12:00",
  checks: (w) => [
    expectThat(
      "Vlnu tří vede Karel z pořadí, pak dva s nejpozdějším termínem",
      offeredSlot(
        w,
        ["Karel", "Lucie", "Marta", "Ondřej", "Jana"],
        "2027-01-12T09:00",
      ),
      ["Karel", "Ondřej", "Jana"],
    ),
  ],
};

const lateLeadsQueue: Scenario = {
  id: "pozde-vede-poradi",
  title: "Pozdní přijetí vede další pořadí",
  story:
    "Klinika má vlnu dvou. Petr a Jana kliknou „Beru“ naráz a Jana přijde pozdě. Recepce pak objedná Lucii a Ondřeje na pozdější termíny než Janin. Druhý den Marek ruší kontrolu.",
  play: (w) => {
    w.config.waves.size = 2;
    w.config.waves.urgentSize = 2;
    w.patient("Eva Ukázková", { exams: ["2027-01-12T09:00"] });
    w.patient("Marek Ukázkový", { exams: ["2027-01-14T10:00"] });
    w.patient("Petr Ukázkový", { exams: ["2027-02-02T09:00"] });
    w.patient("Jana Ukázková", { exams: ["2027-01-25T09:00"] });
    w.patient("Marta Ukázková", { exams: ["2027-01-20T09:00"] });
    w.patient("Lucie Ukázková", {});
    w.patient("Ondřej Ukázkový", {});
    w.at("2027-01-04T08:30", () => w.cancel("Eva", "2027-01-12T09:00"));
    w.at("2027-01-04T09:00", async () => {
      await Promise.all([
        w.click("Petr", accept("2027-01-12T09:00")),
        w.click("Jana", accept("2027-01-12T09:00")),
      ]);
    });
    w.at("2027-01-04T10:00", () => {
      w.deskBooks("Lucie", "2027-01-28T09:00");
      w.deskBooks("Ondřej", "2027-01-29T09:00");
    });
    w.at("2027-01-05T08:00", () => w.cancel("Marek", "2027-01-14T10:00"));
  },
  until: "2027-01-05T12:00",
  checks: (w) => [
    expectThat(
      "Jana přijde pozdě a je v pořadí",
      [outcome(w, "Jana", "accept"), hasTag(w, "Jana", "interest")],
      ["queued", true],
    ),
    expectThat(
      `Vlnu dvou na ${slot("2027-01-14T10:00")} vede Jana z pořadí, pak Ondřej s nejpozdějším termínem`,
      offeredSlot(w, ["Jana", "Marta", "Lucie", "Ondřej"], "2027-01-14T10:00"),
      ["Jana", "Ondřej"],
    ),
  ],
};

const doneRequest: Scenario = {
  id: "hotovy-pozadavek",
  title: "Hotový požadavek dostane nabídku",
  story:
    "Petrův požadavek je vyřízený, jak ho recepce objednala. Janin je otevřený, klinika na něm pracuje. Oba dostanou nabídku na Evin termín.",
  play: (w) => {
    w.patient("Eva Ukázková", { exams: ["2027-01-12T09:00"] });
    w.patient("Petr Ukázkový", { exams: ["2027-01-19T09:00"] });
    w.patient("Jana Ukázková", { exams: ["2027-01-26T09:00"], open: true });
    w.at("2027-01-04T08:30", () => w.cancel("Eva", "2027-01-12T09:00"));
  },
  until: "2027-01-04T12:00",
  checks: (w) => [
    expectThat(
      "Oba dostanou nabídku",
      offeredSlot(w, ["Petr", "Jana"], "2027-01-12T09:00"),
      ["Petr", "Jana"],
    ),
    expectThat(
      "Petrův požadavek je po nabídce znovu vyřízený, Janin zůstane otevřený",
      [isDone(w, "Petr"), isDone(w, "Jana")],
      [true, false],
    ),
  ],
};

const noChannel: Scenario = {
  id: "bez-kanalu",
  title: "Pacient bez aplikace, telefonu i e-mailu",
  story:
    "Petr má nejpozdější termín, ale Medevio mu nemá jak zprávu doručit. Pozdější termín mají i Jana, Karel a Marta.",
  play: (w) => {
    w.patient("Eva Ukázková", { exams: ["2027-01-12T09:00"] });
    w.patient("Petr Ukázkový", {
      exams: ["2027-02-02T09:00"],
      unreachable: true,
    });
    w.patient("Jana Ukázková", { exams: ["2027-01-26T09:00"] });
    w.patient("Karel Ukázkový", { exams: ["2027-01-20T09:00"] });
    w.patient("Marta Ukázková", { exams: ["2027-01-18T09:00"] });
    w.at("2027-01-04T08:30", () => w.cancel("Eva", "2027-01-12T09:00"));
  },
  until: "2027-01-04T12:00",
  checks: (w) => [
    expectThat(
      "Petrova nabídka se uloží a počítá jako odeslaná, nedoručená: zabere místo ve vlně, Marta ji nedostane",
      offeredSlot(w, ["Petr", "Jana", "Karel", "Marta"], "2027-01-12T09:00"),
      ["Petr", "Jana", "Karel"],
    ),
    expectThat(
      "Petrův požadavek má štítek „nabídka odeslána“ a zůstane vyřízený",
      [hasTag(w, "Petr", "offerSent"), isDone(w, "Petr")],
      [true, true],
    ),
  ],
};

const stopSwitch: Scenario = {
  id: "vypinac",
  title: "Klinika zapne vypínač uprostřed vlny",
  story:
    "Na Evin termín jdou nabídky. V 9:00 klinika rozšíření zastaví; v 9:10 Petr klikne „Beru“ a v 9:20 Marek ruší další kontrolu.",
  play: (w) => {
    w.patient("Eva Ukázková", { exams: ["2027-01-12T09:00"] });
    w.patient("Marek Ukázkový", { exams: ["2027-01-13T09:00"] });
    w.patient("Petr Ukázkový", { exams: ["2027-02-02T09:00"] });
    w.patient("Jana Ukázková", { exams: ["2027-01-26T09:00"] });
    w.at("2027-01-04T08:30", () => w.cancel("Eva", "2027-01-12T09:00"));
    w.at("2027-01-04T09:00", () => w.setStopped(true));
    w.at("2027-01-04T09:10", () => w.click("Petr", accept("2027-01-12T09:00")));
    w.at("2027-01-04T09:20", () => w.cancel("Marek", "2027-01-13T09:00"));
  },
  until: "2027-01-04T12:00",
  checks: (w) => [
    expectThat(
      "„Beru“ při vypnutí nic nepřesune: „Nabídky jsou teď pozastavené“",
      [outcome(w, "Petr", "accept"), appointments(w, "Petr")],
      ["stopped", [slot("2027-02-02T09:00")]],
    ),
    expectThat(
      "Po vypnutí nejde žádná nová nabídka a nic se nepřesune",
      [
        offeredSlot(w, ["Petr", "Jana"], "2027-01-13T09:00"),
        clinicMoves(w).length,
      ],
      [[], 0],
    ),
  ],
};

export const WAVE_SCENARIOS: Scenario[] = [
  nobodyAnswers,
  everyoneDeclines,
  twoSlotsOnePatient,
  queuedFirst,
  lateLeadsQueue,
  doneRequest,
  noChannel,
  stopSwitch,
];
