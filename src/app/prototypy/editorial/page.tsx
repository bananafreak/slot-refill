import type { Metadata } from "next";
import { HubPrototype } from "../hub-prototypes";

export const metadata: Metadata = {
  title: "Slot Refill · Editorial",
  robots: { index: false, follow: false },
};

export default function PrototypePage() {
  return <HubPrototype variant="editorial" />;
}
