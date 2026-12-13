import { describe, expect, it } from "vitest";
import { findExtensionTags } from "./clinic-context.ts";

const tag = (id: string, name: string) => ({ id, name });

describe("findExtensionTags", () => {
  it("finds the interest, opt-out and offer-sent tags by name", () => {
    const tags = [
      tag("t-vip", "VIP"),
      tag("t-sent", "Dřívější termín: nabídka odeslána"),
      tag("t-want", "Dřívější termín: chce"),
      tag("t-out", "Dřívější termín: nechce nabídky"),
    ];

    expect(findExtensionTags(tags)).toEqual({
      interest: "t-want",
      optOut: "t-out",
      offerSent: "t-sent",
    });
  });

  it("ignores case and surrounding spaces the clinic may have typed", () => {
    const tags = [
      tag("t-want", " dřívější termín: CHCE "),
      tag("t-out", "Dřívější termín: nechce nabídky"),
      tag("t-sent", "Dřívější termín: nabídka odeslána"),
    ];

    expect(findExtensionTags(tags).interest).toBe("t-want");
  });

  it("names every tag the clinic still has to create", () => {
    const tags = [tag("t-want", "Dřívější termín: chce")];

    expect(() => findExtensionTags(tags)).toThrow(
      /Dřívější termín: nechce nabídky.*Dřívější termín: nabídka odeslána/,
    );
  });

  it("refuses two tags with the same name instead of picking one", () => {
    const tags = [
      tag("t-want", "Dřívější termín: chce"),
      tag("t-want-2", "dřívější termín: chce"),
      tag("t-out", "Dřívější termín: nechce nabídky"),
      tag("t-sent", "Dřívější termín: nabídka odeslána"),
    ];

    expect(() => findExtensionTags(tags)).toThrow(
      /more than one.*Dřívější termín: chce/,
    );
  });
});
