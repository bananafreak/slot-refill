import type { Metadata } from "next";
import copy from "@/content/copy.cs.json";
import {
  createMedevioClient,
  medevioConfigFromEnv,
} from "@/lib/medevio/client";
import { offerLinkConfigFromEnv, readOfferLink } from "@/lib/offer-link";
import { formatPragueSlot } from "@/lib/prague-time";
import { type OfferPage, readOfferPage } from "@/lib/run/offer-page";
import { runConfig } from "@/lib/run-config";
import { choose } from "./actions";
import { OfferChoices, type OfferDisplay } from "./offer-choices";

// The page behind the offer link (ticket 06). It trusts only the signed link: the request and the
// appointment come from it, everything else is read live from the clinic on each load.

export const metadata: Metadata = {
  title: { absolute: "Dřívější termín" },
  referrer: "no-referrer",
};

export default async function OfferLinkPage({
  params,
}: PageProps<"/nabidka/[token]">) {
  const { token } = await params;
  const now = new Date();
  const link = readOfferLink(token, offerLinkConfigFromEnv().secret, now);
  let page: OfferPage = { kind: "unknown" };
  if (link) {
    try {
      const medevio = createMedevioClient(medevioConfigFromEnv());
      page = await readOfferPage(medevio, await runConfig(), link, now);
    } catch (error) {
      console.error(
        "Offer page: not loaded:",
        error instanceof Error ? error.message : "unknown error",
      );
      return (
        <main className="offer">
          <h1>{copy.offer.loadTitle}</h1>
          <p>{copy.offer.loadText}</p>
        </main>
      );
    }
  }
  return (
    <main className="offer">
      <OfferChoices action={choose.bind(null, token)} view={display(page)} />
    </main>
  );
}

/** Only what the page shows goes to the browser: times, formatted here. */
function display(page: OfferPage): OfferDisplay {
  if (
    page.kind === "unknown" ||
    page.kind === "settled" ||
    page.kind === "gone"
  ) {
    return { kind: page.kind };
  }
  const current = page.appointmentStart
    ? formatPragueSlot(page.appointmentStart)
    : null;
  if (page.kind === "expired") {
    return { kind: "expired", current, queued: page.queued };
  }
  if (page.kind !== "open") return { kind: page.kind, current };
  return {
    kind: "open",
    current,
    queued: page.queued,
    joinQueue: page.joinQueue,
    slots: page.slots.map((slot) => ({
      value: slot.start,
      label: formatPragueSlot(slot.start),
      taken: slot.taken,
    })),
  };
}
