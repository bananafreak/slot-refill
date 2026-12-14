import { toOutcome } from "@/app/(sections)/simulace/outcome";
import { resultAt } from "@/app/(sections)/simulace/results";
import { SCENARIOS } from "@/lib/simulation/scenarios";

// The simulation's results for its page (ticket 12), one JSON line per scenario as each finishes,
// so the page fills in while the rest still runs. Public: invented clinic, no Medevio call.

export function GET() {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      for (let index = 0; index < SCENARIOS.length; index++) {
        const outcome = toOutcome(index, await resultAt(index));
        controller.enqueue(encoder.encode(`${JSON.stringify(outcome)}\n`));
      }
      controller.close();
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
