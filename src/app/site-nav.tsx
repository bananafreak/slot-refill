import Link from "next/link";
import { hubAccess } from "./hub-access";
import { type HubCard, hubCards } from "./hub-display";

// The menu on the pages behind the clinic link (ticket 11): the hub's name and its three cards in
// one line, from the same source as the cards, so a part the hub locks is locked here too. Never on
// a patient's offer page.

export async function SiteNav({ current }: { current: HubCard["key"] }) {
  const cards = hubCards(await hubAccess());
  return (
    <nav className="site-nav" aria-label="Menu">
      <Link href="/" className="site-nav-home">
        Medevio Connect
      </Link>
      <ul>
        {cards.map(({ key, title, href, note }) => (
          <li key={key}>
            {href === null ? (
              <span className="site-nav-closed" title={note}>
                {title}
              </span>
            ) : href === "/spec" ? (
              // A route handler serving static HTML, not a page: a plain link.
              <a href={href}>{title}</a>
            ) : (
              <Link
                href={href}
                aria-current={key === current ? "page" : undefined}
              >
                {title}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
