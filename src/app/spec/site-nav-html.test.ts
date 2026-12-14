import { describe, expect, it } from "vitest";
import { hubCards } from "../hub-display";
import { siteNavHtml, withSiteNav } from "./site-nav-html";

// The product case page's menu: the same parts and locks as the hub's cards.

describe("siteNavHtml", () => {
  it("links only the product case and the hub without the clinic cookie", () => {
    const nav = siteNavHtml(hubCards({ kind: "locked" }));
    expect(nav).toContain('<a href="/" class="site-nav-home">');
    expect(nav).toContain(
      '<a href="/spec" aria-current="page">Product case</a>',
    );
    expect(nav).not.toContain('href="/demo"');
    expect(nav).not.toContain('href="/klinika"');
    expect(nav).toContain(
      '<span class="site-nav-closed" title="Otevřete odkazem pro kliniku.">Klinika</span>',
    );
  });

  it("links all three with the cookie", () => {
    const nav = siteNavHtml(
      hubCards({ kind: "open", clinic: null, demo: true }),
    );
    expect(nav).toContain('<a href="/demo">Živá ukázka</a>');
    expect(nav).toContain('<a href="/klinika">Klinika</a>');
  });
});

describe("withSiteNav", () => {
  it("puts the menu first in the body", () => {
    expect(withSiteNav('<html><body class="x"><h1>A</h1>', "<nav></nav>")).toBe(
      '<html><body class="x">\n<nav></nav><h1>A</h1>',
    );
  });
});
