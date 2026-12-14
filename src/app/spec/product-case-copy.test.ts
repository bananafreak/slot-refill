import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import copy from "@/content/copy.cs.json";
import { renderProductCase } from "./product-case-copy";

describe("product case copy", () => {
  it("renders the shared headline and all editorial placeholders", () => {
    const template = readFileSync("docs/product-case.html", "utf8");
    const html = renderProductCase(template);
    expect(html).toContain(copy.site.heroTitle);
    expect(html).toContain(copy.productCase.text.priceTitle);
    expect(html).not.toMatch(/\{\{(?:copy|shared):|\{\{copy-data\}\}/);
  });

  it("fails loudly when a copy key is missing", () => {
    expect(() => renderProductCase("{{copy:unknown}}")).toThrow(
      "Missing product case copy",
    );
  });
});
