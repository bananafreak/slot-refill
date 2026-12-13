import { describe, expect, it } from "vitest";
import { offerText } from "./offer-message.ts";
import { at } from "./test-clinic.ts";

const LINK = "https://slot-refill.vercel.app/nabidka/abc";

describe("offerText", () => {
  it("names the slot and the current appointment, and says the appointment stays unless the patient picks another", () => {
    expect(
      offerText({
        slotStart: at("2026-12-17T09:00"),
        appointmentStart: at("2027-01-08T10:30"),
        link: LINK,
      }),
    ).toBe(
      "Dobrý den, uvolnil se dřívější termín čt 17. 12. v 9:00 (váš současný termín je 8. 1.). " +
        `Vyberte si zde:\n${LINK}\n` +
        "Termín dostane ten, kdo potvrdí první. Když odmítnete nebo nic neuděláte, váš současný termín zůstává. " +
        "Na zprávu neodpovídejte, volbu udělejte v odkazu.",
    );
  });

  it("leaves out the current appointment for a patient without one", () => {
    expect(
      offerText({
        slotStart: at("2026-12-20T14:05"),
        appointmentStart: null,
        link: LINK,
      }),
    ).toBe(
      "Dobrý den, uvolnil se dřívější termín ne 20. 12. v 14:05. " +
        `Vyberte si zde:\n${LINK}\n` +
        "Termín dostane ten, kdo potvrdí první. Na zprávu neodpovídejte, volbu udělejte v odkazu.",
    );
  });

  it("stays within one message of Medevio (700 characters)", () => {
    const text = offerText({
      slotStart: at("2026-12-17T09:00"),
      appointmentStart: at("2027-01-08T10:30"),
      link: `https://slot-refill.vercel.app/nabidka/${"x".repeat(120)}`,
    });
    expect(text.length).toBeLessThanOrEqual(700);
  });
});
