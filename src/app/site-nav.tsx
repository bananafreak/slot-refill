import { hubAccess } from "./hub-access";
import { hubCards } from "./hub-display";
import { SiteNavLinks } from "./site-nav-links";

// The menu on the pages behind the clinic link (ticket 11): the hub's name and its three cards in
// one line, from the same source as the cards, so a part the hub locks is locked here too. It sits
// in the sections' layout, so a move between the demo and the clinic keeps it. Never on a
// patient's offer page.

export async function SiteNav() {
  const items = hubCards(await hubAccess()).map(
    ({ key, title, href, note }) => ({ key, title, href, note }),
  );
  return <SiteNavLinks items={items} />;
}
