import "server-only";
import { isOffer } from "../planner/offer-message.ts";
import { formatPragueSlot } from "../prague-time.ts";
import { prague } from "./clinic.ts";
import { expectThat, type Scenario } from "./report.ts";
import {
  accept,
  allOffers,
  appointments,
  bookedAt,
  clinicMoves,
  hasTag,
  offered,
  outcome,
  queueMessages,
  slot,
} from "./scenario-helpers.ts";

// The scenarios (ticket 12): short stories of what can happen around a freed slot, each with what
// the spec and the glossary expect. Slice 1: the five core ones. All patients are invented; every
// appointment is a "Kontrola" in the one calendar unless a story says otherwise.

const noCandidate: Scenario = {
  id: "nikdo-nemuze",
  title: "Zrušení, které nikdo nemůže vzít",
  story:
    "Eva ruší kontrolu ve čtvrtek. Petr má kontrolu dřív, Jana jen odběr krve: nikdo nemá pozdější termín téhož typu.",
  play: (w) => {
    w.patient("Eva Ukázková", { exams: ["2027-01-07T09:00"] });
    w.patient("Petr Ukázkový", { exams: ["2027-01-05T10:00"] });
    w.patient("Jana Ukázková", { bloodTest: "2027-01-20T09:00" });
    w.at("2027-01-04T08:30", () => w.cancel("Eva", "2027-01-07T09:00"));
  },
  until: "2027-01-07T09:00",
  checks: (w) => [
    expectThat("Nikdo nedostane nabídku", allOffers(w), 0),
    expectThat("Nikdo se nepřesune", clinicMoves(w).length, 0),
    expectThat(
      `Termín ${slot("2027-01-07T09:00")} zůstane volný`,
      bookedAt(w, "2027-01-07T09:00"),
      0,
    ),
  ],
};

const firstAcceptWins: Scenario = {
  id: "prvni-beru-vyhrava",
  title: "Dva pacienti kliknou „Beru“ ve stejnou chvíli",
  story:
    "Eva ruší kontrolu ve středu za týden. Nabídku dostanou tři pacienti s nejpozdějším termínem; Petr a Jana kliknou „Beru“ ve stejnou chvíli.",
  play: (w) => {
    w.patient("Eva Ukázková", { exams: ["2027-01-13T09:00"] });
    w.patient("Petr Ukázkový", { exams: ["2027-02-01T10:00"] });
    w.patient("Jana Ukázková", { exams: ["2027-01-25T10:00"] });
    w.patient("Karel Ukázkový", { exams: ["2027-01-20T10:00"] });
    w.patient("Marta Ukázková", { exams: ["2027-01-18T10:00"] });
    w.at("2027-01-04T08:30", () => w.cancel("Eva", "2027-01-13T09:00"));
    w.at("2027-01-04T09:00", async () => {
      await Promise.all([
        w.click("Petr", accept("2027-01-13T09:00")),
        w.click("Jana", accept("2027-01-13T09:00")),
      ]);
    });
  },
  until: "2027-01-04T12:00",
  checks: (w) => {
    const wanted = slot("2027-01-13T09:00");
    const winners = ["Petr", "Jana"].filter((n) =>
      appointments(w, n).includes(wanted),
    );
    const loser =
      winners.length === 1 ? (winners[0] === "Petr" ? "Jana" : "Petr") : null;
    const kept = {
      Petr: slot("2027-02-01T10:00"),
      Jana: slot("2027-01-25T10:00"),
    };
    return [
      expectThat(
        "Nabídku dostanou tři pacienti s nejpozdějším termínem (vlna 3)",
        ["Petr", "Jana", "Karel", "Marta"].filter((n) =>
          offered(w, n).includes(wanted),
        ),
        ["Petr", "Jana", "Karel"],
      ),
      expectThat(
        `Na ${wanted} se přesune právě jeden z nich`,
        winners.length,
        1,
      ),
      expectThat(
        `V kalendáři je na ${wanted} jediný termín`,
        bookedAt(w, "2027-01-13T09:00"),
        1,
      ),
      expectThat(
        "Druhý si nechá svůj termín",
        loser ? appointments(w, loser) : null,
        loser ? [kept[loser as keyof typeof kept]] : "jeden přesunutý",
      ),
      expectThat(
        "Druhý dostane štítek „chce“ a zprávu „Jste v pořadí“ (pozdní přijetí)",
        loser ? [hasTag(w, loser, "interest"), queueMessages(w, loser)] : null,
        [true, 1],
      ),
    ];
  },
};

const chain: Scenario = {
  id: "retez",
  title: "Řetěz: přesun uvolní pozdější termín",
  story:
    "Eva ruší kontrolu. Nabídku dostanou Lucie, Karel a Jana; Karel odmítne, Jana bere. Janin uvolněný termín jde dál, Karel ho vezme, a jeho uvolněný termín vidí Lucie na své stránce.",
  play: (w) => {
    w.patient("Eva Ukázková", { exams: ["2027-01-12T09:00"] });
    w.patient("Petr Ukázkový", { exams: ["2027-01-19T09:00"] });
    w.patient("Jana Ukázková", { exams: ["2027-01-26T09:00"] });
    w.patient("Karel Ukázkový", { exams: ["2027-02-02T09:00"] });
    w.patient("Lucie Ukázková", { exams: ["2027-02-09T09:00"] });
    w.at("2027-01-04T08:30", () => w.cancel("Eva", "2027-01-12T09:00"));
    w.at("2027-01-04T09:00", () => w.click("Karel", { kind: "decline" }));
    w.at("2027-01-04T09:30", () => w.click("Jana", accept("2027-01-12T09:00")));
    w.at("2027-01-04T10:00", () =>
      w.click("Karel", accept("2027-01-26T09:00")),
    );
    w.at("2027-01-04T10:30", () => w.open("Lucie"));
  },
  until: "2027-01-04T12:00",
  checks: (w) => {
    const karelsOffer = w
      .thread("Karel")
      .filter(isOffer)
      .find((m) => m.text.includes(slot("2027-01-26T09:00")));
    const lucie = w.views.find((v) => v.patient === "Lucie")?.view;
    const free =
      lucie?.kind === "open"
        ? lucie.slots
            .filter((s) => !s.taken)
            .map((s) => formatPragueSlot(s.start))
        : [];
    const moves = clinicMoves(w);
    const movers = moves.map((m) => m.requestId);
    const jana = w.examReservations("Jana").find((r) => !r.canceledAt);
    return [
      expectThat(
        "Nabídku dostanou tři pacienti s nejpozdějším termínem (vlna 3)",
        ["Petr", "Jana", "Karel", "Lucie"].filter((n) =>
          offered(w, n).includes(slot("2027-01-12T09:00")),
        ),
        ["Jana", "Karel", "Lucie"],
      ),
      expectThat(
        `Jana se přesune na ${slot("2027-01-12T09:00")}`,
        appointments(w, "Jana"),
        [slot("2027-01-12T09:00")],
      ),
      expectThat(
        "Janin uvolněný termín 26. 1. dostane Karel hned po přesunu, ne až při kontrole podle rozvrhu",
        karelsOffer?.createdAt ?? "žádná nabídka",
        prague("2027-01-04T09:30"),
      ),
      expectThat(
        `Karel se přesune na ${slot("2027-01-26T09:00")}`,
        appointments(w, "Karel"),
        [slot("2027-01-26T09:00")],
      ),
      expectThat(
        `Karlův uvolněný termín ${slot("2027-02-02T09:00")} vidí Lucie na stránce své nabídky`,
        free,
        [slot("2027-02-02T09:00")],
      ),
      expectThat(
        "Nikdo se nepřesune dvakrát ani na pozdější termín",
        new Set(movers).size === movers.length &&
          moves.every((m) => Date.parse(m.to.start) < Date.parse(m.from.start)),
        true,
      ),
      expectThat(
        "Přesunutý termín nese poznámku „přesunuto z termínu …“",
        jana?.note?.startsWith("přesunuto z termínu 26. 1. 2027 9:00") ?? false,
        true,
      ),
      expectThat(
        "Po přesunu zmizí štítek „nabídka odeslána“",
        [hasTag(w, "Jana", "offerSent"), hasTag(w, "Karel", "offerSent")],
        [false, false],
      ),
    ];
  },
};

const expiredLink: Scenario = {
  id: "prosly-odkaz",
  title: "„Beru“ po 24 hodinách",
  story:
    "Petr dostane nabídku, ale klikne „Beru“ až druhý den, kdy odkaz vypršel. Pak se přidá do pořadí.",
  play: (w) => {
    w.patient("Eva Ukázková", { exams: ["2027-01-12T09:00"] });
    w.patient("Petr Ukázkový", { exams: ["2027-01-19T09:00"] });
    w.at("2027-01-04T08:30", () => w.cancel("Eva", "2027-01-12T09:00"));
    w.at("2027-01-05T09:00", () => w.click("Petr", accept("2027-01-12T09:00")));
    w.at("2027-01-05T09:05", () => w.open("Petr"));
    w.at("2027-01-05T09:10", () => w.click("Petr", { kind: "join-queue" }));
  },
  until: "2027-01-05T12:00",
  checks: (w) => {
    const view = w.views.find((v) => v.patient === "Petr")?.view;
    return [
      expectThat(
        "„Beru“ po 24 hodinách, kdy odkaz vypršel, nic nepřesune",
        outcome(w, "Petr", "accept"),
        "expired",
      ),
      expectThat("Petr si nechá svůj termín", appointments(w, "Petr"), [
        slot("2027-01-19T09:00"),
      ]),
      expectThat(
        "Stránka řekne, že nabídka vypršela, a nabídne „Chci být v pořadí“",
        view?.kind === "expired"
          ? { kind: view.kind, queued: view.queued }
          : view?.kind,
        { kind: "expired", queued: false },
      ),
      expectThat(
        "Po „Chci být v pořadí“ má štítek „chce“ a zprávu „Jste v pořadí“",
        [hasTag(w, "Petr", "interest"), queueMessages(w, "Petr")],
        [true, 1],
      ),
    ];
  },
};

const optedOut: Scenario = {
  id: "odhlaseni",
  title: "Odhlášený pacient a další zrušení",
  story:
    "Na Evin termín dostanou nabídku Ondřej, Jana a Petr. Jana klikne „Neposílat“, Ondřej „Nechci“, Petr bere. Petrův uvolněný termín i další den zrušený Markův termín by Janě seděly; Markův sedí i Zdeňkovi.",
  play: (w) => {
    w.patient("Eva Ukázková", { exams: ["2027-01-12T09:00"] });
    w.patient("Marek Ukázkový", { exams: ["2027-01-14T10:00"] });
    w.patient("Zdeněk Ukázkový", { exams: ["2027-01-15T10:00"] });
    w.patient("Petr Ukázkový", { exams: ["2027-01-19T09:00"] });
    w.patient("Jana Ukázková", { exams: ["2027-01-26T09:00"] });
    w.patient("Ondřej Ukázkový", { exams: ["2027-01-28T09:00"] });
    w.at("2027-01-04T08:30", () => w.cancel("Eva", "2027-01-12T09:00"));
    w.at("2027-01-04T09:00", () => w.click("Jana", { kind: "opt-out" }));
    w.at("2027-01-04T09:15", () => w.click("Ondřej", { kind: "decline" }));
    w.at("2027-01-04T09:30", () => w.click("Petr", accept("2027-01-12T09:00")));
    w.at("2027-01-05T08:00", () => w.cancel("Marek", "2027-01-14T10:00"));
  },
  until: "2027-01-05T12:00",
  checks: (w) => [
    expectThat(
      "Jana má štítek „nechce nabídky“",
      hasTag(w, "Jana", "optOut"),
      true,
    ),
    expectThat(
      "Jana po odhlášení nedostane žádnou další nabídku",
      offered(w, "Jana"),
      [slot("2027-01-12T09:00")],
    ),
    expectThat("Jana si nechá svůj termín", appointments(w, "Jana"), [
      slot("2027-01-26T09:00"),
    ]),
    expectThat(
      `Petrův uvolněný termín ${slot("2027-01-19T09:00")} dostane Ondřej, který jen odmítl`,
      offered(w, "Ondřej").includes(slot("2027-01-19T09:00")),
      true,
    ),
    expectThat(
      `Markův zrušený termín ${slot("2027-01-14T10:00")} dostane Zdeněk, ne Jana`,
      offered(w, "Zdeněk").includes(slot("2027-01-14T10:00")),
      true,
    ),
  ],
};

export const SCENARIOS: Scenario[] = [
  noCandidate,
  firstAcceptWins,
  chain,
  expiredLink,
  optedOut,
];
