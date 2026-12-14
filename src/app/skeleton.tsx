// Grey blocks in the shape of what is still loading from Medevio, for the pages' loading states.

export function Bar({
  width = "100%",
  height = 14,
}: {
  width?: string;
  height?: number;
}) {
  return <span className="skeleton" style={{ width, height }} />;
}

export function Loading({ children }: { children: React.ReactNode }) {
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="visually-hidden">Načítám…</span>
      {children}
    </div>
  );
}
