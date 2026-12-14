/**
 * The pages the patient pane keeps loaded, with `path` among them once. Used as a state updater:
 * the check belongs here, not in the render that queued it, which may be stale by then.
 */
export function keepOpened(paths: string[], path: string): string[] {
  return paths.includes(path) ? paths : [...paths, path];
}
