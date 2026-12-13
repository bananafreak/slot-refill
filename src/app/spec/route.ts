import { readFile } from "node:fs/promises";
import { join } from "node:path";

// The product case page lives in docs/ as one self-contained HTML file; serve it as built.
export const dynamic = "force-static";

export async function GET() {
  const html = await readFile(
    join(process.cwd(), "docs", "product-case.html"),
    "utf8",
  );
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
