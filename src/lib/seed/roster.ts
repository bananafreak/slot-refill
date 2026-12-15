import type { SeedRole } from "./plan.ts";

// The invented test patients (ticket 02). Each carries an external id under SEED_SOURCE, so the
// seed finds them again and the live demo (ticket 10) can refuse anyone outside this set.
// No phone and no e-mail: the live demo shows each offer as the patient sees it (ticket 10).

export const SEED_SOURCE = "slot-refill-seed";

/** The test clinic (ticket 01); the live demo runs over it and nowhere else (ticket 10). */
export const TEST_CLINIC_SLUG = "connect-test-pavel-bukartyk";

/** The test clinic's request types (ticket 01): eligible, and one that must not be moved. */
export const SEED_TYPES = {
  eligible: "a62ea4f5-4f75-427f-8f0e-d93b66aa7d23", // Objednání vyšetření
  followUp: "cd016512-2ca5-4a87-bf3d-3e870b483764", // Objednání na odběr
  // Two more eligible types (ticket 10): a freed slot goes only to its own type's candidates.
  work: "6308ee61-017f-41b8-95c0-22d2b5177cb3", // Pracovně-lékařská prohlídka
  driving: "f751f4ff-616a-4b3b-852a-d540642f6cef", // Posudek o zdravotní způsobilosti k řízení vozidla
  // Two the clinic may switch on in its settings (ticket 13): their patients wait in the calendar.
  health: "d3b77b1e-0275-4747-b158-a89cdccd53c4", // Zdravotní obtíže
  school: "1f99aa13-d119-4aeb-b0fe-d685b12e9bd2", // Potvrzení pro potřeby školy/školky
} as const;

/**
 * The request types the test clinic's settings list, the demo's five (ticket 13): the three on
 * from the start and two the clinic may switch on. The follow-up type is never among them.
 */
export const DEMO_TYPE_IDS: readonly string[] = [
  SEED_TYPES.eligible,
  SEED_TYPES.work,
  SEED_TYPES.driving,
  SEED_TYPES.health,
  SEED_TYPES.school,
];

/**
 * The types the test clinic's pages colour, in one set so the demo and the clinic overview give a
 * type the same colour: the demo's five and the follow-up type its calendar shows.
 */
export const TONED_TYPE_IDS: readonly string[] = [
  ...DEMO_TYPE_IDS,
  SEED_TYPES.followUp,
];

export type SeedPatient = {
  externalId: string;
  name: string;
  surname: string;
  dob: string;
  sex: "FEMALE" | "MALE";
};

// External ids stay stable: the seed finds the patients already in the clinic by them.
export const SEED_PATIENTS: Record<SeedRole, SeedPatient> = {
  // Cancels every cycle; outside the candidates.
  freed: {
    externalId: "freed",
    name: "Eva",
    surname: "Pokusná",
    dob: "1984-03-12",
    sex: "FEMALE",
  },
  later1: {
    externalId: "later-1",
    name: "Lucie",
    surname: "Ukázková",
    dob: "1991-07-04",
    sex: "FEMALE",
  },
  later2: {
    externalId: "later-2",
    name: "Tomáš",
    surname: "Smyšlený",
    dob: "1978-11-23",
    sex: "MALE",
  },
  later3: {
    externalId: "later-3",
    name: "Alena",
    surname: "Námětová",
    dob: "1982-02-14",
    sex: "FEMALE",
  },
  later4: {
    externalId: "later-4",
    name: "Martin",
    surname: "Modelový",
    dob: "1975-06-29",
    sex: "MALE",
  },
  later5: {
    externalId: "later-5",
    name: "Jana",
    surname: "Fiktivní",
    dob: "1999-10-02",
    sex: "FEMALE",
  },
  // Latest appointment, so the first untagged candidate in every wave.
  later6: {
    externalId: "later-6",
    name: "Petr",
    surname: "Vzorový",
    dob: "1986-01-30",
    sex: "MALE",
  },
  // Five more candidates, between the weekly ones (ticket 10).
  later7: {
    externalId: "later-7",
    name: "Ondřej",
    surname: "Příkladný",
    dob: "1980-04-18",
    sex: "MALE",
  },
  later8: {
    externalId: "later-8",
    name: "Zuzana",
    surname: "Testová",
    dob: "1993-08-09",
    sex: "FEMALE",
  },
  later9: {
    externalId: "later-9",
    name: "Pavla",
    surname: "Návrhová",
    dob: "1972-03-27",
    sex: "FEMALE",
  },
  later10: {
    externalId: "later-10",
    name: "Jiří",
    surname: "Zkušební",
    dob: "1965-11-11",
    sex: "MALE",
  },
  later11: {
    externalId: "later-11",
    name: "Klára",
    surname: "Vzorná",
    dob: "2001-06-21",
    sex: "FEMALE",
  },
  // Two later candidates of each type the clinic may switch on (ticket 13).
  later12: {
    externalId: "later-12",
    name: "Daniel",
    surname: "Ilustrační",
    dob: "1987-04-09",
    sex: "MALE",
  },
  later13: {
    externalId: "later-13",
    name: "Simona",
    surname: "Školní",
    dob: "2013-09-01",
    sex: "FEMALE",
  },
  later14: {
    externalId: "later-14",
    name: "Lenka",
    surname: "Smyšlenková",
    dob: "1970-12-05",
    sex: "FEMALE",
  },
  later15: {
    externalId: "later-15",
    name: "Adam",
    surname: "Žákovský",
    dob: "2016-03-15",
    sex: "MALE",
  },
  // Appointments soon after the freed slot, for the demo to cancel (ticket 10).
  soon1: {
    externalId: "soon-1",
    name: "Marek",
    surname: "Pokusný",
    dob: "1989-09-14",
    sex: "MALE",
  },
  soon2: {
    externalId: "soon-2",
    name: "Eliška",
    surname: "Cvičná",
    dob: "1997-01-08",
    sex: "FEMALE",
  },
  soon3: {
    externalId: "soon-3",
    name: "Filip",
    surname: "Nácvikový",
    dob: "1983-12-03",
    sex: "MALE",
  },
  soon4: {
    externalId: "soon-4",
    name: "Tereza",
    surname: "Šablonová",
    dob: "1990-02-25",
    sex: "FEMALE",
  },
  soon5: {
    externalId: "soon-5",
    name: "Radek",
    surname: "Makétový",
    dob: "1977-07-16",
    sex: "MALE",
  },
  // One appointment to cancel of each type the clinic may switch on (ticket 13).
  soon6: {
    externalId: "soon-6",
    name: "Roman",
    surname: "Zástupný",
    dob: "1981-08-22",
    sex: "MALE",
  },
  soon7: {
    externalId: "soon-7",
    name: "Veronika",
    surname: "Předlohová",
    dob: "2014-05-30",
    sex: "FEMALE",
  },
  tagged1: {
    externalId: "tagged",
    name: "Hana",
    surname: "Zájemná",
    dob: "1995-05-17",
    sex: "FEMALE",
  },
  tagged2: {
    externalId: "tagged-2",
    name: "Ivana",
    surname: "Ochotná",
    dob: "1988-12-01",
    sex: "FEMALE",
  },
  followUp: {
    externalId: "follow-up",
    name: "Karel",
    surname: "Odběrový",
    dob: "1969-09-08",
    sex: "MALE",
  },
  // Two more of the type that is never moved, to see it is never offered (ticket 10).
  followUp2: {
    externalId: "follow-up-2",
    name: "Božena",
    surname: "Nalačno",
    dob: "1958-05-19",
    sex: "FEMALE",
  },
  followUp3: {
    externalId: "follow-up-3",
    name: "Vojtěch",
    surname: "Odběrný",
    dob: "1975-10-02",
    sex: "MALE",
  },
};
