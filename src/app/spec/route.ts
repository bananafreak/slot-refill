import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { hubAccess } from "../hub-access";
import { hubCards } from "../hub-display";
import { renderProductCase } from "./product-case-copy";
import { siteNavHtml, withSiteNav } from "./site-nav-html";

// The product case page lives in docs/ as an HTML template; serve it with the menu of
// the other pages put in, its locks from the visitor's cookie like the hub's cards.

export async function GET() {
  const page = await readFile(
    join(process.cwd(), "docs", "product-case.html"),
    "utf8",
  );
  const nav = siteNavHtml(hubCards(await hubAccess()));
  return new Response(withSiteNav(renderProductCase(page), nav), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
