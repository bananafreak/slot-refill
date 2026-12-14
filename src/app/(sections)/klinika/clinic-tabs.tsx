import Link from "next/link";
import "./clinic.css";

// The clinic's two tabs (ticket 11): the overview and the settings. On each page and its loading
// state rather than in a layout, so a move between them stays instant (a layout that reads the
// cookie would hold the move) and a visitor without the cookie never sees them.

const TABS = [
  { key: "overview", title: "Přehled", href: "/klinika" },
  { key: "settings", title: "Nastavení", href: "/klinika/nastaveni" },
] as const;

export type ClinicTab = (typeof TABS)[number]["key"];

export function ClinicTabs({ current }: { current: ClinicTab }) {
  return (
    <nav className="clinic-tabs" aria-label="Klinika">
      {TABS.map(({ key, title, href }) => (
        <Link
          key={key}
          href={href}
          aria-current={key === current ? "page" : undefined}
        >
          {title}
        </Link>
      ))}
    </nav>
  );
}
