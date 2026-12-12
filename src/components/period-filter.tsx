import Link from "@/components/link";
import type { Period } from "@/lib/analytics";

const KEYS: [string, string][] = [["week", "Week"], ["month", "Month"], ["quarter", "Quarter"], ["fy", "FY"], ["all", "All"]];

/** One row of period controls above the charts; a custom range opens below. */
export function PeriodFilter({ base, p, extra = {}, members }: { base: string; p: Period; extra?: Record<string, string | undefined>; members?: { id: number; name: string }[] }) {
  const qs = (o: Record<string, string | undefined>) => { const u = new URLSearchParams(); for (const [k, v] of Object.entries({ ...extra, ...o })) if (v) u.set(k, v); const s = u.toString(); return s ? `${base}?${s}` : base; };
  return (
    <div className="space-y-2">
      <div className="flex gap-1 rounded-2xl bg-[#ECEEF2] p-1" role="group" aria-label="Period">
        {KEYS.map(([k, l]) => (
          <Link key={k} href={qs({ period: k === "all" ? undefined : k })} aria-current={p.key === k ? "true" : undefined}
            className={`flex-1 rounded-xl py-1.5 text-center text-[13px] ${p.key === k ? "bg-white font-bold shadow-sm" : "font-semibold text-mute"}`}>{l}</Link>
        ))}
      </div>
      <details open={p.key === "custom"}>
        <summary className="cursor-pointer list-none text-xs font-bold text-navy">{p.key === "custom" ? p.label : "Custom range"} ▾</summary>
        <form action={base} className="mt-2 grid grid-cols-2 gap-2">
          <input type="hidden" name="period" value="custom" />
          <input type="date" name="from" defaultValue={p.key === "custom" ? p.from ?? "" : ""} aria-label="From" required className="field" />
          <input type="date" name="to" defaultValue={p.key === "custom" ? p.to ?? "" : ""} aria-label="To" required className="field" />
          {extra.member && <input type="hidden" name="member" value={extra.member} />}
          <button className="btn btn-navy col-span-2">Apply</button>
        </form>
      </details>
      {members && (
        <form action={base} className="flex gap-2">
          {extra.period && <input type="hidden" name="period" value={extra.period} />}
          {extra.from && <input type="hidden" name="from" value={extra.from} />}
          {extra.to && <input type="hidden" name="to" value={extra.to} />}
          <select name="member" defaultValue={extra.member ?? ""} aria-label="Member" className="field flex-1">
            <option value="">Whole chapter</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <button className="btn btn-navy px-4">Show</button>
        </form>
      )}
    </div>
  );
}
