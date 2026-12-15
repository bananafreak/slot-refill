import type { CSSProperties } from "react";

// One colour per request type, the same wherever a type shows: the demo's calendar and the patient
// pane, the clinic overview's header. Pages that show the same set of types in the clinic's order
// give each the same tone.

/** The palette's size: `--type-0` to `--type-5` in the global styles. */
export const TYPE_TONES = 6;

/** Each shown type's tone index: its place among the shown types in the clinic's order. */
export function typeTones(
  clinicOrder: readonly string[],
  shown: Iterable<string | null>,
): Map<string, number> {
  const set = new Set(shown);
  return new Map(
    clinicOrder
      .filter((id) => set.has(id))
      .map((id, index) => [id, index % TYPE_TONES]),
  );
}

/** The style that colours a `.type-tag`; none for a type without a tone. */
export function toneStyle(tone: number | undefined): CSSProperties {
  return (
    tone === undefined ? {} : { "--type": `var(--type-${tone})` }
  ) as CSSProperties;
}
