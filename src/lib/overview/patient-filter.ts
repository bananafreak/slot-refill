// The front desk's patient search (ticket 07): only the slots whose steps name the patient, with
// those steps marked. Runs in the browser over the rows already on the page.

/** Any row with steps that name patients: the builder's, or the page's formatted one. */
type Row = { steps: { patient: string | null }[] };

export type Found<R extends Row> = { row: R; marked: boolean[] };

/** Lower case without diacritics: "Šťastný" is found by "stastny". */
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("cs");

export function filterByPatient<R extends Row>(
  slots: R[],
  query: string,
): Found<R>[] {
  const wanted = plain(query.trim());
  if (!wanted) {
    return slots.map((row) => ({ row, marked: row.steps.map(() => false) }));
  }
  return slots.flatMap((row) => {
    const marked = row.steps.map(
      (step) => !!step.patient && plain(step.patient).includes(wanted),
    );
    return marked.some(Boolean) ? [{ row, marked }] : [];
  });
}
