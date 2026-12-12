import Link from "@/components/link";
import { requireUser } from "@/lib/auth";
import { myFollowUps, type FollowItem } from "@/lib/leads";
import { completeFollowUpAction, completeMeetingFollowUpAction } from "@/app/actions/leads";
import { istDay, fmtDayLabel } from "@/lib/time";
import { Icon } from "@/components/icons";

function Item({ it, tone }: { it: FollowItem; tone: string }) {
  return (
    <li className="card flex items-center gap-3 p-3">
      <Link href={it.href} className="flex min-w-0 flex-1 items-center gap-3">
        <span className={`flex h-10 w-10 flex-none items-center justify-center rounded-xl ${tone}`}><Icon name={it.kind === "lead" ? "brief" : "cal"} size={18} /></span>
        <span className="min-w-0"><span className="block text-sm font-bold">{it.action}</span><span className="block truncate text-xs text-mute">{it.title} · {it.sub}</span></span>
      </Link>
      <form action={it.kind === "lead" ? completeFollowUpAction : completeMeetingFollowUpAction}>
        <input type="hidden" name="id" value={it.id} />
        <button aria-label={`Mark done: ${it.action}`} className="flex h-10 w-10 items-center justify-center rounded-xl border border-line text-good"><Icon name="check" size={18} /></button>
      </form>
    </li>
  );
}

export default async function FollowUps() {
  const user = await requireUser();
  if (!user.memberId) return <div className="card p-6 text-sm text-mute">Your login is not linked to a member profile.</div>;
  const items = await myFollowUps(user.memberId);
  const today = istDay(new Date());
  const week = istDay(new Date(Date.now() + 7 * 86400000));
  const overdue = items.filter((i) => i.due < today), todays = items.filter((i) => i.due === today);
  const soon = items.filter((i) => i.due > today && i.due <= week), later = items.filter((i) => i.due > week);
  const byDay = new Map<string, FollowItem[]>();
  for (const i of soon) byDay.set(i.due, [...(byDay.get(i.due) ?? []), i]);
  return (
    <div className="space-y-3">
      <Link href="/business" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />My Business</Link>
      <h1 className="font-display text-[26px] font-extrabold">Follow-ups</h1>
      <div className="grid grid-cols-3 gap-2">
        <a href="#overdue" className="card p-2.5 text-center"><div className={`font-display text-xl font-extrabold ${overdue.length ? "text-brand" : "text-mute"}`}>{overdue.length}</div><div className="text-[11px] text-mute">Overdue</div></a>
        <a href="#today" className="card p-2.5 text-center"><div className={`font-display text-xl font-extrabold ${todays.length ? "text-warn" : "text-mute"}`}>{todays.length}</div><div className="text-[11px] text-mute">Today</div></a>
        <a href="#upcoming" className="card p-2.5 text-center"><div className="font-display text-xl font-extrabold text-navy">{soon.length + later.length}</div><div className="text-[11px] text-mute">Upcoming</div></a>
      </div>
      {items.length === 0 && <div className="card p-6 text-center text-sm text-mute">You&apos;re all caught up. Follow-ups you plan on leads and one-to-one outcomes show here.</div>}
      {overdue.length > 0 && <section id="overdue" className="space-y-2"><h2 className="font-display text-[15px] font-bold text-brand">Overdue</h2><ul className="space-y-2">{overdue.map((i) => <Item key={i.key} it={i} tone="bg-brand text-white" />)}</ul></section>}
      {todays.length > 0 && <section id="today" className="space-y-2"><h2 className="font-display text-[15px] font-bold">Today</h2><ul className="space-y-2">{todays.map((i) => <Item key={i.key} it={i} tone="bg-warn-soft text-warn" />)}</ul></section>}
      <div id="upcoming" />
      {[...byDay.entries()].map(([d, list]) => <section key={d} className="space-y-2"><h2 className="font-display text-[15px] font-bold">{fmtDayLabel(d)}</h2><ul className="space-y-2">{list.map((i) => <Item key={i.key} it={i} tone="bg-canvas text-navy" />)}</ul></section>)}
      {later.length > 0 && <section className="space-y-2"><h2 className="font-display text-[15px] font-bold text-mute">Later</h2><ul className="space-y-2">{later.map((i) => <Item key={i.key} it={{ ...i, sub: `${i.sub} · ${fmtDayLabel(i.due)}` }} tone="bg-canvas text-mute" />)}</ul></section>}
    </div>
  );
}
