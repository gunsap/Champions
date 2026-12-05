import { inr } from "@/lib/time";

type S = { total: number; contacted: number; qualified: number; negotiation: number; won: number; wonValue: number };

/** Each lead counted once, at the furthest stage it reached. */
export function Funnel({ s, title = "Lead to customer" }: { s: S; title?: string }) {
  const rows: [string, number][] = [["Leads generated", s.total], ["Contacted", s.contacted], ["Qualified", s.qualified], ["Negotiation", s.negotiation], ["Won customers", s.won]];
  const max = Math.max(1, s.total);
  return (
    <section className="card p-4">
      <div className="flex items-baseline justify-between"><h2 className="font-display text-[15px] font-bold">{title}</h2>{s.wonValue > 0 && <span className="text-xs font-bold text-good">{inr(s.wonValue)} won</span>}</div>
      <ol className="mt-3 space-y-1.5">
        {rows.map(([label, n], i) => {
          const pct = (n / max) * 100;
          const prev = i ? rows[i - 1][1] : 0;
          return (
            <li key={label} className="flex items-center gap-2">
              <span className="w-[6.5rem] flex-none text-xs text-mute">{label}</span>
              <span className="relative h-7 flex-1 overflow-hidden rounded-lg bg-canvas">
                <span className={`absolute inset-y-0 left-0 rounded-lg ${i === 4 ? "bg-good" : "bg-navy"}`} style={{ width: `${Math.max(pct, n ? 6 : 0)}%`, opacity: i === 4 ? 1 : 1 - i * 0.15 }} />
                <span className={`relative flex h-full items-center px-2 font-display text-sm font-bold ${pct > 18 ? "text-white" : "text-ink"}`}>{n}</span>
              </span>
              <span className="w-10 flex-none text-right text-[11px] text-mute">{i && prev ? `${Math.round((n / prev) * 100)}%` : ""}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
