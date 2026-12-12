/** Shown at once when a page is tapped, while the server prepares it. */
export default function Loading() {
  return (
    <div className="space-y-3" aria-busy="true" aria-live="polite" data-page-loading>
      <span className="sr-only">Loading…</span>
      <div className="h-24 animate-pulse rounded-[18px] bg-navy/15" />
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex animate-pulse items-center gap-3 rounded-[18px] border border-line bg-white p-4">
          <div className="h-12 w-12 flex-none rounded-xl bg-line" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-2/3 rounded bg-line" />
            <div className="h-3 w-1/2 rounded bg-line" />
          </div>
        </div>
      ))}
    </div>
  );
}
