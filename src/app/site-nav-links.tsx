"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { HubCard } from "./hub-display";

// The menu's links: the layout keeps them across a move, so the current part comes from the path.

type Item = Pick<HubCard, "key" | "title" | "href" | "note">;

export function SiteNavLinks({ items }: { items: Item[] }) {
  const path = usePathname();
  return (
    // The demo's panes run wider than the clinic's page; the menu lines up with either.
    <div
      className={path === "/demo" ? "site-nav-frame wide" : "site-nav-frame"}
    >
      <nav className="site-nav" aria-label="Menu">
        <Link href="/" className="site-nav-home">
          Medevio Connect
        </Link>
        <ul>
          {items.map(({ key, title, href, note }) => (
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
                  aria-current={
                    path === href || path.startsWith(`${href}/`)
                      ? "page"
                      : undefined
                  }
                >
                  {title}
                </Link>
              )}
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
