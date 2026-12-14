import type { HubCard } from "../hub-display";

// The menu of the other pages (site-nav.tsx) as plain HTML, for the product case page: that page is
// one self-contained file in docs/, so the route puts the menu in as it serves it.

export function siteNavHtml(cards: readonly HubCard[]): string {
  const items = cards
    .map(({ key, title, href, note }) => {
      if (key === "spec") {
        return `<li><a href="/spec" aria-current="page">${escapeHtml(title)}</a></li>`;
      }
      if (href === null) {
        return `<li><span class="site-nav-closed" title="${escapeHtml(note ?? "")}">${escapeHtml(title)}</span></li>`;
      }
      return `<li><a href="${href}">${escapeHtml(title)}</a></li>`;
    })
    .join("");
  return `<style>${STYLE}</style><nav class="site-nav" aria-label="Menu"><div class="in"><a href="/" class="site-nav-home">Medevio Connect</a><ul>${items}</ul></div></nav>`;
}

/** Puts the menu first in the body; the page unchanged if it has no body tag. */
export function withSiteNav(html: string, nav: string): string {
  return html.replace(/<body[^>]*>/, (body) => `${body}\n${nav}`);
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

// Same look as globals.css .site-nav, on the product case page's own variables.
const STYLE = [
  ".site-nav{padding:20px max(5vw,16px) 0;font-size:14px}",
  ".site-nav .in{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:8px 24px}",
  ".site-nav ul{display:flex;flex-wrap:wrap;gap:4px 20px;margin:0;padding:0;list-style:none}",
  ".site-nav li{margin:0}",
  ".site-nav a{color:var(--ink2);text-decoration:none}",
  ".site-nav a:hover{color:var(--ink)}",
  ".site-nav .site-nav-home{color:var(--ink);font-weight:600;letter-spacing:.04em;text-transform:uppercase}",
  '.site-nav a[aria-current="page"]{color:var(--ink);font-weight:600;text-decoration:underline 2px var(--med);text-underline-offset:6px}',
  ".site-nav-closed{color:var(--ink2);opacity:.5;cursor:not-allowed}",
].join("");
