import type { SeedRole } from "./plan.ts";

// The invented test patients (ticket 02). Each carries an external id under SEED_SOURCE, so the
// seed finds them again and the live demo (ticket 10) can refuse anyone outside this set.
// No phone and no e-mail, except the one patient Pavel approved, whose address comes from
// SEED_CONTACT_EMAIL and never enters the repo.

export const SEED_SOURCE = "slot-refill-seed";

/** The test clinic's request types (ticket 01): eligible, and one that must not be moved. */
export const SEED_TYPES = {
  eligible: "a62ea4f5-4f75-427f-8f0e-d93b66aa7d23", // Objednání vyšetření
  followUp: "cd016512-2ca5-4a87-bf3d-3e870b483764", // Objednání na odběr
} as const;

export type SeedPatient = {
  externalId: string;
  name: string;
  surname: string;
  dob: string;
  sex: "FEMALE" | "MALE";
  /** The one patient with Pavel's e-mail, to see an offer arrive in the patient app. */
  contact?: true;
};

export const SEED_PATIENTS: Record<SeedRole, SeedPatient> = {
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
  // Latest appointment, so the first untagged candidate in every wave.
  later3: {
    externalId: "later-3",
    name: "Petr",
    surname: "Vzorový",
    dob: "1986-01-30",
    sex: "MALE",
    contact: true,
  },
  tagged: {
    externalId: "tagged",
    name: "Hana",
    surname: "Zájemná",
    dob: "1995-05-17",
    sex: "FEMALE",
  },
  followUp: {
    externalId: "follow-up",
    name: "Karel",
    surname: "Odběrový",
    dob: "1969-09-08",
    sex: "MALE",
  },
};
