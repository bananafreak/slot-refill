import { SiteNav } from "@/app/site-nav";

// The demo and the clinic share the menu: a move between them swaps only the page under it.

export default function SectionsLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="sections">
      <SiteNav />
      {children}
    </div>
  );
}
