import "server-only";
import { type MedevioClient, MedevioError } from "../medevio/client.ts";
import type { OfferLinkConfig } from "../offer-link.ts";
import type { Choice } from "../planner/choice.ts";
import type { OfferLinkFacts } from "../planner/offer-state.ts";
import { type OfferView, viewOffer } from "../planner/offer-view.ts";
import type { RunConfig, Snapshot } from "../planner/snapshot.ts";
import { type ChoiceRun, runChoice } from "./choice-run.ts";
import { executeSteps } from "./execute.ts";
import { runOffers } from "./offer-run.ts";
import { readThreads } from "./read-pages.ts";
import {
  type RequestFields,
  type ReservationRow,
  readSnapshot,
  toRequest,
} from "./read-snapshot.ts";

// The offer page's reads and writes: the clinic's snapshot with the link's request in it, the
// page's view of it, and a patient's click carried out. The link's signature is checked before
// any of this runs; the request comes from the link, never from anything else the page sends.

/** The clinic, plus the link's request and its thread; null for a request this clinic lacks. */
export async function readOfferSnapshot(
  medevio: MedevioClient,
  config: RunConfig,
  requestId: string,
  now: Date,
): Promise<Snapshot | null> {
  const [snapshot, clinic, row] = await Promise.all([
    readSnapshot(medevio, config, now),
    medevio.clinic(),
    readRequest(medevio, requestId),
  ]);
  if (!row || row.clinicId !== clinic.id) return null;
  const request = toRequest(row, true, row.reservations);
  await readThreads(medevio, [request]);
  snapshot.requests = [
    ...snapshot.requests.filter((r) => r.id !== request.id),
    request,
  ];
  return snapshot;
}

type RequestRow = RequestFields & { reservations: ReservationRow[] };

async function readRequest(
  medevio: MedevioClient,
  requestId: string,
): Promise<RequestRow | null> {
  try {
    return await medevio.get<RequestRow>(
      `/patientRequests/${encodeURIComponent(requestId)}`,
    );
  } catch (error) {
    if (error instanceof MedevioError && error.status === 404) return null;
    throw error;
  }
}

/**
 * The configuration for one offer link: its request's own type stays eligible, so an offer sent
 * before the clinic switched the type off is honoured until its link expires (ticket 13). Runs
 * for new offers keep the clinic's choice.
 */
export function honourOfferType(config: RunConfig, typeId: string): RunConfig {
  return config.eligibleTypeIds.includes(typeId)
    ? config
    : { ...config, eligibleTypeIds: [...config.eligibleTypeIds, typeId] };
}

async function linkConfig(
  medevio: MedevioClient,
  config: RunConfig,
  requestId: string,
): Promise<RunConfig> {
  const row = await readRequest(medevio, requestId);
  return row ? honourOfferType(config, row.userECRF.id) : config;
}

export type OfferPage = OfferView | { kind: "unknown" };

export async function readOfferPage(
  medevio: MedevioClient,
  config: RunConfig,
  link: OfferLinkFacts,
  now: Date,
): Promise<OfferPage> {
  const offerConfig = await linkConfig(medevio, config, link.requestId);
  const snapshot = await readOfferSnapshot(
    medevio,
    offerConfig,
    link.requestId,
    now,
  );
  return snapshot
    ? viewOffer(snapshot, link, offerConfig)
    : { kind: "unknown" };
}

export async function chooseOnOffer(
  medevio: MedevioClient,
  config: RunConfig,
  link: OfferLinkFacts,
  choice: Choice,
  linkUrls: OfferLinkConfig,
  /** The clock; the simulation passes its own (ticket 12). */
  now: () => Date = () => new Date(),
): Promise<ChoiceRun> {
  const offerConfig = await linkConfig(medevio, config, link.requestId);
  return runChoice(
    {
      read: () =>
        readOfferSnapshot(medevio, offerConfig, link.requestId, now()),
      execute: (steps) => executeSteps(medevio, steps, linkUrls, now()),
    },
    link,
    choice,
    offerConfig,
  );
}

/**
 * The chain: our move fires no cancellation webhook, so the run for the slot it freed starts here,
 * right after the move (ADR-003); the sweep would get to it later anyway.
 */
export const offerFreedSlot = (
  medevio: MedevioClient,
  config: RunConfig,
  linkConfig: OfferLinkConfig,
  reservationId: string,
  now: Date = new Date(),
) =>
  runOffers(
    medevio,
    config,
    linkConfig,
    { kind: "announced", reservationIds: [reservationId] },
    now,
  );
