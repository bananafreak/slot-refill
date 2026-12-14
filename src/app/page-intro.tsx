import type { ReactNode } from "react";
import { Icon, type IconName } from "./line-icon";

// The line under the menu that says what the page shows, in the colour and icon of its card on the
// hub.

const ICONS: Record<PageIntroTone, IconName> = {
  demo: "play",
  clinic: "chart",
};

type PageIntroTone = "demo" | "clinic";

export function PageIntro({
  tone,
  children,
}: {
  tone: PageIntroTone;
  children: ReactNode;
}) {
  return (
    <div className={`page-intro page-intro-${tone}`}>
      <span className="page-intro-icon" aria-hidden="true">
        <Icon name={ICONS[tone]} />
      </span>
      <p>{children}</p>
    </div>
  );
}
