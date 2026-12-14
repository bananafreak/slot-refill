import "server-only";
import { expectThat, type Scenario } from "./report.ts";
import {
  allOffers,
  bookedAt,
  offered,
  offeredSlot,
  slot,
} from "./scenario-helpers.ts";

// Which cancellations become freed slots (ticket 12): a type never offered, the lead time, the
// desk faster than the webhook, two lengths in one calendar, the webhook twice and never.

const neverOffered: Scenario = {
  id: "typ-se-nenabizi",
  title: "Typ požadavku, který se nikdy nenabízí",
  story:
    "Eva ruší odběr krve. Petr má odběr krve později, ale odběr krve není mezi povolenými typy.",
  play: (w) => {
    w.patient("Eva Ukázková", { bloodTest: "2027-01-07T09:00" });
    w.patient("Petr Ukázkový", { bloodTest: "2027-01-20T09:00" });
    w.at("2027-01-04T08:30", () => w.cancel("Eva", "2027-01-07T09:00"));
  },
  until: "2027-01-07T09:00",
  checks: (w) => [expectThat("Nikdo nedostane nabídku", allOffers(w), 0)],
};

const withinLeadTime: Scenario = {
  id: "do-tri-hodin",
  title: "Termín, který začíná do tří hodin",
  story:
    "V pondělí v 8:30 Eva ruší kontrolu na 11:00 téhož dne. Petr by mohl přijít dřív.",
  play: (w) => {
    w.patient("Eva Ukázková", { exams: ["2027-01-04T11:00"] });
    w.patient("Petr Ukázkový", { exams: ["2027-01-19T09:00"] });
    w.at("2027-01-04T08:30", () => w.cancel("Eva", "2027-01-04T11:00"));
  },
  until: "2027-01-04T11:00",
  checks: (w) => [
    expectThat(
      "Termín do tří hodin se nenabízí, nikdo nedostane nabídku",
      allOffers(w),
      0,
    ),
  ],
};

const deskFaster: Scenario = {
  id: "recepce-obsadila",
  title: "Recepce termín obsadí dřív, než přijde webhook",
  story:
    "Eva ruší kontrolu; o dvě sekundy později na ten čas recepce objedná Zuzanu. Webhook přijde až potom.",
  play: (w) => {
    w.patient("Eva Ukázková", { exams: ["2027-01-12T09:00"] });
    w.patient("Petr Ukázkový", { exams: ["2027-01-19T09:00"] });
    w.patient("Zuzana Ukázková", {});
    w.at("2027-01-04T08:30", () => w.cancel("Eva", "2027-01-12T09:00"));
    w.at("2027-01-04T08:30:02", () =>
      w.deskBooks("Zuzana", "2027-01-12T09:00"),
    );
  },
  until: "2027-01-04T12:00",
  checks: (w) => [
    expectThat(
      "Termín, který recepce už obsadila, se nenabízí",
      allOffers(w),
      0,
    ),
    expectThat(
      `Na ${slot("2027-01-12T09:00")} je jediný termín, Zuzanin`,
      bookedAt(w, "2027-01-12T09:00"),
      1,
    ),
  ],
};

const twoLengths: Scenario = {
  id: "dvacet-a-tricet",
  title: "Dvacetiminutový typ vedle třicetiminutového",
  story:
    "Marek ruší kontrolu (30 minut) a recepce do jejího času objedná Zuzaně konzultaci (20 minut) od 9:20. Pak Eva ruší jinou kontrolu. Petr má jen pozdější konzultaci, Jana pozdější kontrolu.",
  play: (w) => {
    w.patient("Marek Ukázkový", { exams: ["2027-01-12T09:00"] });
    w.patient("Eva Ukázková", { exams: ["2027-01-14T10:00"] });
    w.patient("Petr Ukázkový", { consults: ["2027-01-19T09:00"] });
    w.patient("Jana Ukázková", { exams: ["2027-01-26T09:00"] });
    w.patient("Zuzana Ukázková", {});
    w.at("2027-01-04T08:30", () => w.cancel("Marek", "2027-01-12T09:00"));
    w.at("2027-01-04T08:30:02", () =>
      w.deskBooks("Zuzana", "2027-01-12T09:20", w.clinic.consultId),
    );
    w.at("2027-01-04T09:00", () => w.cancel("Eva", "2027-01-14T10:00"));
  },
  until: "2027-01-04T12:00",
  checks: (w) => [
    expectThat(
      `Kontrolu ${slot("2027-01-12T09:00")}, do které zasahuje konzultace, nedostane nikdo`,
      offeredSlot(w, ["Petr", "Jana"], "2027-01-12T09:00"),
      [],
    ),
    expectThat(
      `Kontrolu ${slot("2027-01-14T10:00")} dostane Jana, Petr s konzultací ne`,
      offeredSlot(w, ["Petr", "Jana"], "2027-01-14T10:00"),
      ["Jana"],
    ),
  ],
};

const webhookTwice: Scenario = {
  id: "webhook-dvakrat",
  title: "Webhook přijde dvakrát",
  story:
    "Eva ruší kontrolu a Medevio pošle webhook dvakrát, podruhé o minutu později. Pozdější termín mají Petr, Jana a Karel.",
  play: (w) => {
    w.patient("Eva Ukázková", { exams: ["2027-01-12T09:00"] });
    w.patient("Petr Ukázkový", { exams: ["2027-01-19T09:00"] });
    w.patient("Jana Ukázková", { exams: ["2027-01-26T09:00"] });
    w.patient("Karel Ukázkový", { exams: ["2027-02-02T09:00"] });
    w.nextWebhook("twice");
    w.at("2027-01-04T08:30", () => w.cancel("Eva", "2027-01-12T09:00"));
  },
  until: "2027-01-04T12:00",
  checks: (w) => [
    expectThat(
      "Každý dostane nabídku jednou, nic se nepošle dvakrát",
      ["Petr", "Jana", "Karel"].map((name) => offered(w, name).length),
      [1, 1, 1],
    ),
  ],
};

const webhookLost: Scenario = {
  id: "webhook-neprisel",
  title: "Webhook nepřijde",
  story:
    "Eva ruší kontrolu, ale webhook se ztratí. Známé omezení (ADR-003): kontrola podle rozvrhu nezačne neohlášené zrušení, protože z dat nepozná, kdo rušil; termín propadne.",
  play: (w) => {
    w.patient("Eva Ukázková", { exams: ["2027-01-12T09:00"] });
    w.patient("Petr Ukázkový", { exams: ["2027-01-19T09:00"] });
    w.nextWebhook("drop");
    w.at("2027-01-04T08:30", () => w.cancel("Eva", "2027-01-12T09:00"));
  },
  until: "2027-01-05T12:00",
  checks: (w) => [
    expectThat(
      "Bez webhooku nikdo nabídku nedostane, ani při kontrole podle rozvrhu",
      allOffers(w),
      0,
    ),
  ],
};

export const FREED_SCENARIOS: Scenario[] = [
  neverOffered,
  withinLeadTime,
  deskFaster,
  twoLengths,
  webhookTwice,
  webhookLost,
];
