import Link from "@/components/link";
import { requireUser } from "@/lib/auth";
import { recognition } from "@/lib/analytics";
import { Avatar } from "@/components/avatar";
import { Icon } from "@/components/icons";
import { Tabs } from "@/components/tabs";
import { istDay } from "@/lib/time";

function shift(month: string, by: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return d.toISOString().slice(0, 7);
}
const label = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

export default async function Recognition({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  await requireUser();
  const current = istDay(new Date()).slice(0, 7);
  const last = shift(current, -1);
  const sp = await searchParams;
  const month = sp.m && /^\d{4}-\d{2}$/.test(sp.m) && sp.m <= current ? sp.m : current;
  const awards = await recognition(month);
  return (
    <div className="space-y-3">
      <Link href="/business" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />My Business</Link>
      <h1 className="font-display text-[26px] font-extrabold">Monthly recognition</h1>
      <Tabs active={month === current ? "/recognition" : `/recognition?m=${month}`} items={[{ href: "/recognition", label: "This month" }, { href: `/recognition?m=${last}`, label: "Last month" }]} />
      <p className="text-sm text-mute">{label(month)}{month === current ? " so far. Final on the last day of the month." : "."} Awards count activity, not just business value.</p>
      <ul className="space-y-2">{awards.map((a) => (
        <li key={a.key} className="card p-4">
          <div className="flex items-start gap-3">
            <span className={`flex h-10 w-10 flex-none items-center justify-center rounded-xl ${a.winners.length ? "bg-warn-soft text-warn" : "bg-canvas text-mute"}`}><Icon name="star" size={20} /></span>
            <div className="min-w-0 flex-1"><h2 className="font-display text-[15px] font-bold">{a.title}</h2><p className="text-xs text-mute">{a.why}</p></div>
          </div>
          {a.winners.length === 0 ? <p className="mt-2 text-sm text-mute">Not yet awarded this month.</p> : (
            <div className="mt-3 flex flex-wrap gap-3">{a.winners.map((w) => (
              <Link key={w.id} href={`/members/${w.id}`} className="flex items-center gap-2">
                <Avatar memberId={w.id} name={w.name} hasPhoto={!!w.photoAt} version={w.photoAt ? new Date(w.photoAt).getTime() : null} size={40} radius={12} />
                <span className="text-sm font-bold">{w.name}</span>
              </Link>
            ))}</div>
          )}
        </li>
      ))}</ul>
    </div>
  );
}
