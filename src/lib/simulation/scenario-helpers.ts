import "server-only";
import { isQueueMessage } from "../planner/marks.ts";
import { isOffer } from "../planner/offer-message.ts";
import { formatPragueSlot } from "../prague-time.ts";
import { prague } from "./clinic.ts";
import type { World } from "./world.ts";

// What a scenario's checks read from the world, in the words the stories use.

/** The slot an offer's text names, as the patient reads it ("út 12. 1. v 9:00"). */
export const offerSlotLabel = (text: string) =>
  text.match(/termín (\S+ \d+\. \d+\. v \d+:\d+)/)?.[1] ?? "";

export const slot = (local: string) => formatPragueSlot(prague(local));

/** The slots our offers to the patient named, oldest offer first. */
export const offered = (world: World, name: string) =>
  world
    .thread(name)
    .filter(isOffer)
    .map((m) => offerSlotLabel(m.text));

/** The patient's active "Kontrola" appointments. */
export const appointments = (world: World, name: string) =>
  world
    .examReservations(name)
    .filter((r) => !r.canceledAt)
    .map((r) => formatPragueSlot(r.start));

export const hasTag = (
  world: World,
  name: string,
  tag: keyof World["clinic"]["tags"],
) => world.examRequest(name).tagIds.includes(world.clinic.tags[tag]);

export const queueMessages = (world: World, name: string) =>
  world.thread(name).filter(isQueueMessage).length;

export const outcome = (world: World, name: string, choice: string) =>
  world.clicks.find((c) => c.patient === name && c.choice === choice)?.outcome;

export const clinicMoves = (world: World) =>
  world.clinic.state.log.flatMap((e) => (e.kind === "move" ? [e] : []));

export const accept = (local: string) =>
  ({ kind: "accept", slotStart: prague(local) }) as const;

/** Every offer the clinic sent, to anyone, on any request. */
export const allOffers = (world: World) =>
  world.clinic.state.messages.filter(isOffer).length;

/** Active appointments in the calendar starting at this Prague time. */
export const bookedAt = (world: World, local: string) =>
  world.clinic.state.reservations.filter(
    (r) => !r.canceledAt && r.start === prague(local),
  ).length;

/** Which of these patients our offers named this slot to. */
export const offeredSlot = (world: World, names: string[], local: string) =>
  names.filter((name) => offered(world, name).includes(slot(local)));

/** The patient's "Kontrola" request is done ("Vyřízeno"). */
export const isDone = (world: World, name: string) =>
  world.examRequest(name).doneAt !== null;

/** The free slots the patient's offer page showed when last opened. */
export const pageSlots = (world: World, name: string) => {
  const view = world.views.filter((v) => v.patient === name).at(-1)?.view;
  return view?.kind === "open"
    ? view.slots.map(
        (s) => `${formatPragueSlot(s.start)}${s.taken ? " (obsazeno)" : ""}`,
      )
    : [view?.kind ?? "neotevřeno"];
};
