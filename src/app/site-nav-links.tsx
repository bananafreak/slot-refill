"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import copy from "@/content/copy.cs.json";
import type { HubCard } from "./hub-display";
import { Icon } from "./line-icon";
import { SITE_NAV_STYLE } from "./site-nav-style";

// The menu's links: the layout keeps them across a move, so the current part comes from the path.

type Item = Pick<HubCard, "key" | "title" | "href" | "note">;

export function SiteNavLinks({ items }: { items: Item[] }) {
  const path = usePathname();
  return (
    <div className="site-nav-frame">
      <style>{SITE_NAV_STYLE}</style>
      <nav className="site-nav" aria-label="Menu">
        <Link href="/" className="site-nav-home">
          <span className="site-nav-mark">
            <Icon name="move" />
          </span>
          <span className="site-nav-name">{copy.hub.name}</span>
        </Link>
        <ul>
          {items.map(({ key, title, href, note }) => (
            <li key={key} className={`site-nav-${key}`}>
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
