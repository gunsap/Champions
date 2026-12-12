import Link from "@/components/link";
import { requireUser, isLeadership } from "@/lib/auth";
import { awaitingMe, awaitingThem, upcoming, needsWrapUp, history, stats, byMember, inRange } from "@/lib/one-to-ones";
import { istDay, fmtDayLabel, TZ } from "@/lib/time";
import { MeetingCard } from "@/components/meeting-card";
import { Tabs } from "@/components/tabs";
import { Avatar } from "@/components/avatar";
import { Icon } from "@/components/icons";

function Tile({ n, label, tone = "text-navy" }: { n: number | string; label: string; tone?: string }) {
  return <div className="card p-2.5 text-center"><div className={`font-display text-xl font-extrabold ${tone}`}>{n}</div><div className="text-[11px] leading-tight text-mute">{label}</div></div>;
}

/** Month grid with a dot on days that have meetings. */
function MonthGrid({ month, days, selected }: { month: Date; days: Set<string>; selected?: string }) {
  const y = Number(new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric" }).format(month));
  const mo = Number(new Intl.DateTimeFormat("en-CA", { timeZone: TZ, month: "numeric" }).format(month));
  const first = new Date(Date.UTC(y, mo - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7; // Monday first
  const count = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const today = istDay(new Date());
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: count }, (_, i) => `${y}-${String(mo).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`)];
  const prev = `${mo === 1 ? y - 1 : y}-${String(mo === 1 ? 12 : mo - 1).padStart(2, "0")}`;
  const next = `${mo === 12 ? y + 1 : y}-${String(mo === 12 ? 1 : mo + 1).padStart(2, "0")}`;
  return (
    <section className="card p-3">
      <div className="mb-2 flex items-center justify-between">
        <Link href={`/one-to-one?month=${prev}`} aria-label="Previous month" className="flex h-9 w-9 items-center justify-center rounded-lg bg-canvas"><Icon name="back" size={16} /></Link>
        <span className="font-display text-[15px] font-bold">{new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(first)}</span>
        <Link href={`/one-to-one?month=${next}`} aria-label="Next month" className="flex h-9 w-9 items-center justify-center rounded-lg bg-canvas"><Icon name="chev" size={16} /></Link>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-mute">{["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i}>{d}</span>)}</div>
      <div className="mt-1 grid grid-cols-7 gap-1 text-center text-sm">
        {cells.map((c, i) => c ? (
          <Link key={c} href={`/one-to-one?month=${c.slice(0, 7)}&day=${c}`} aria-label={`${c}${days.has(c) ? ", has meetings" : ""}`}
            className={`relative flex h-9 items-center justify-center rounded-lg ${selected === c ? "bg-navy font-bold text-white" : c === today ? "bg-brand-soft font-bold text-brand" : ""}`}>
            {Number(c.slice(8))}{days.has(c) && <span className={`absolute bottom-1 h-1 w-1 rounded-full ${selected === c ? "bg-white" : "bg-brand"}`} />}
          </Link>
        ) : <span key={`e${i}`} />)}
      </div>
    </section>
  );
}

export default async function OneToOne({ searchParams }: { searchParams: Promise<{ tab?: string; month?: string; day?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const me = user.memberId;
  const lead = isLeadership(user);
  const tab = sp.tab === "history" || sp.tab === "chapter" ? sp.tab : me ? "mine" : "chapter";
  const tabs = [...(me ? [{ href: "/one-to-one", label: "My meetings" }, { href: "/one-to-one?tab=history", label: "History" }] : []), ...(lead ? [{ href: "/one-to-one?tab=chapter", label: "Chapter" }] : [])];
  const activeHref = tab === "mine" ? "/one-to-one" : `/one-to-one?tab=${tab}`;

  const header = (
    <>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-[26px] font-extrabold">One-to-One</h1>
        {me && <Link href="/one-to-one/new" className="btn btn-primary px-3 text-[13px]"><Icon name="plus" size={16} />Request</Link>}
      </div>
      {tabs.length > 1 && <Tabs active={activeHref} items={tabs} />}
    </>
  );

  if (tab === "chapter" && lead) {
    const [s, rows] = await Promise.all([stats(null), byMember()]);
    return (
      <div className="space-y-3">
        {header}
        <div className="grid grid-cols-3 gap-2">
          <Tile n={s.total} label="Total" /><Tile n={s.scheduled} label="Scheduled" /><Tile n={s.completed} label="Completed" tone="text-good" />
          <Tile n={s.pending} label="Pending" tone="text-warn" /><Tile n={s.cancelled} label="Cancelled / declined" tone="text-mute" /><Tile n={`${s.conversion}%`} label="Led to opportunity" tone="text-brand" />
        </div>
        <section className="card">
          <h2 className="p-4 pb-2 font-display text-[15px] font-bold">Meetings by member</h2>
          <div className="grid grid-cols-[1fr_auto_auto_auto] gap-x-3 px-4 pb-1 text-[11px] font-semibold text-mute"><span>Member</span><span>Done</span><span>Next</span><span>Opps</span></div>
          <ul className="divide-y divide-line">
            {rows.map((r) => (
              <li key={r.id}><Link href={`/members/${r.id}`} className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-x-3 px-4 py-2.5">
                <span className="flex min-w-0 items-center gap-2"><Avatar memberId={r.id} name={r.name} hasPhoto={!!r.photoAt} version={r.photoAt?.getTime()} size={30} radius={8} /><span className="truncate text-sm font-semibold">{r.name}</span></span>
                <span className="w-9 text-center font-display font-bold text-good">{r.completed}</span>
                <span className="w-9 text-center font-display font-bold text-navy">{r.scheduled}</span>
                <span className="w-9 text-center font-display font-bold text-brand">{r.leads}</span>
              </Link></li>
            ))}
          </ul>
        </section>
      </div>
    );
  }
  if (!me) return <div className="space-y-3">{header}<div className="card p-6 text-sm text-mute">Your login is not linked to a member profile.</div></div>;

  if (tab === "history") {
    const rows = await history(me);
    return (
      <div className="space-y-3">
        {header}
        {rows.length === 0 ? <p className="card p-6 text-center text-sm text-mute">Completed and cancelled meetings will show here.</p>
          : <ul className="space-y-2">{rows.map((m) => <li key={m.id}><MeetingCard m={m} me={me} note={m.status === "completed" && m.outcomes === 0 ? "Outcome not recorded" : undefined} /></li>)}</ul>}
      </div>
    );
  }

  const monthStart = sp.month && /^\d{4}-\d{2}$/.test(sp.month) ? new Date(`${sp.month}-01T00:00:00+05:30`) : new Date(`${istDay(new Date()).slice(0, 7)}-01T00:00:00+05:30`);
  const monthEnd = new Date(new Date(monthStart).setMonth(monthStart.getMonth() + 1) + 86400000);
  const [s, mineNow, theirs, next, wrap, monthRows] = await Promise.all([stats(me), awaitingMe(me), awaitingThem(me), upcoming(me), needsWrapUp(me), inRange(me, monthStart, monthEnd)]);
  const days = new Set(monthRows.map((m) => istDay(m.startsAt)));
  const dayRows = sp.day ? monthRows.filter((m) => istDay(m.startsAt) === sp.day) : null;
  const future = next.filter((m) => m.startsAt.getTime() > Date.now());
  const groups = new Map<string, typeof future>();
  for (const m of future) { const k = istDay(m.startsAt); groups.set(k, [...(groups.get(k) ?? []), m]); }

  return (
    <div className="space-y-3">
      {header}
      <div className="grid grid-cols-4 gap-2">
        <Tile n={s.scheduled} label="Scheduled" /><Tile n={s.completed} label="Completed" tone="text-good" />
        <Tile n={s.pending} label="Pending" tone="text-warn" /><Tile n={`${s.conversion}%`} label="To opportunity" tone="text-brand" />
      </div>
      {mineNow.length > 0 && (
        <section className="space-y-2"><h2 className="font-display text-[15px] font-bold text-brand">Waiting for your answer ({mineNow.length})</h2>
          <ul className="space-y-2">{mineNow.map((m) => <li key={m.id}><MeetingCard m={m} me={me} highlight note={m.status === "proposed" ? "Reply to new time" : "Accept or suggest a time"} /></li>)}</ul></section>
      )}
      {wrap.length > 0 && (
        <section className="space-y-2"><h2 className="font-display text-[15px] font-bold">Did these happen?</h2>
          <ul className="space-y-2">{wrap.map((m) => <li key={m.id}><MeetingCard m={m} me={me} highlight note="Mark done and record outcome" /></li>)}</ul></section>
      )}
      <MonthGrid month={monthStart} days={days} selected={sp.day} />
      {dayRows ? (
        <section className="space-y-2">
          <div className="flex items-center justify-between"><h2 className="font-display text-[15px] font-bold">{fmtDayLabel(sp.day!)}</h2><Link href="/one-to-one" className="text-sm font-bold text-brand">Show upcoming</Link></div>
          {dayRows.length === 0 ? <p className="card p-4 text-sm text-mute">No meetings that day.</p> : <ul className="space-y-2">{dayRows.map((m) => <li key={m.id}><MeetingCard m={m} me={me} /></li>)}</ul>}
        </section>
      ) : future.length === 0 && theirs.length === 0 && mineNow.length === 0 && wrap.length === 0 ? (
        <div className="card p-6 text-center">
          <span className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-brand"><Icon name="cal" /></span>
          <p className="font-bold">No meetings coming up</p>
          <p className="mt-1 text-sm text-mute">Book one from a Smart Match, a member&apos;s profile, or here.</p>
          <div className="mt-4 grid grid-cols-2 gap-2"><Link href="/matches" className="btn btn-soft">Smart Matches</Link><Link href="/one-to-one/new" className="btn btn-primary">Request</Link></div>
        </div>
      ) : (
        [...groups.entries()].map(([d, rows]) => (
          <section key={d} className="space-y-2"><h2 className="font-display text-[15px] font-bold">{fmtDayLabel(d)}</h2>
            <ul className="space-y-2">{rows.map((m) => <li key={m.id}><MeetingCard m={m} me={me} /></li>)}</ul></section>
        ))
      )}
      {!dayRows && theirs.length > 0 && (
        <section className="space-y-2"><h2 className="font-display text-[15px] font-bold text-mute">Waiting for their reply</h2>
          <ul className="space-y-2">{theirs.map((m) => <li key={m.id}><MeetingCard m={m} me={me} /></li>)}</ul></section>
      )}
    </div>
  );
}
