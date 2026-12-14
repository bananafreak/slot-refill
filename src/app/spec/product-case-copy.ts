import copy from "@/content/copy.cs.json";

// The HTML is a template; editorial content lives in the same JSON as the other pages.
export function renderProductCase(html: string): string {
  const values = new Map(Object.entries(copy.productCase.text));
  const shared = new Map(Object.entries(copy.site));
  const data = JSON.stringify(copy.productCase.data).replaceAll("<", "\\u003c");

  return html.replace(
    /\{\{(copy-data|(?:copy|shared):\w+)\}\}/g,
    (_, token: string) => {
      if (token === "copy-data") return data;
      const [scope, key] = token.split(":");
      const value = (scope === "shared" ? shared : values).get(key ?? "");
      if (value === undefined)
        throw new Error(`Missing product case copy: ${token}`);
      return escapeHtml(value);
    },
  );
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
