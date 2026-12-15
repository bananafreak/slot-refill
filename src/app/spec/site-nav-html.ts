import copy from "@/content/copy.cs.json";
import type { HubCard } from "../hub-display";
import { SITE_NAV_STYLE } from "../site-nav-style";

// The menu of the other pages (site-nav.tsx) as plain HTML, for the product case page: that page is
// one self-contained file in docs/, so the route puts the menu in as it serves it.

export function siteNavHtml(cards: readonly HubCard[]): string {
  const items = cards
    .map(({ key, title, href, note }) => {
      if (key === "spec") {
        return `<li class="site-nav-${key}"><a href="/spec" aria-current="page">${escapeHtml(title)}</a></li>`;
      }
      if (href === null) {
        return `<li class="site-nav-${key}"><span class="site-nav-closed" title="${escapeHtml(note ?? "")}">${escapeHtml(title)}</span></li>`;
      }
      return `<li class="site-nav-${key}"><a href="${href}">${escapeHtml(title)}</a></li>`;
    })
    .join("");
  return `<style>${SITE_NAV_STYLE}</style><nav class="site-nav" aria-label="Menu"><div class="in"><a href="/" class="site-nav-home"><span class="site-nav-mark"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V4M6 10l6-6 6 6M4 20h16"/></svg></span><span class="site-nav-name">${escapeHtml(copy.hub.name)}</span></a><ul>${items}</ul></div></nav>`;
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
