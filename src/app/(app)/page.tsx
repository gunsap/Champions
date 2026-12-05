import Link from "next/link";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/db";
import { getMember, completeness } from "@/lib/members";
import { Avatar } from "@/components/avatar";
import { Icon } from "@/components/icons";

export default async function Home() {
  const user = await requireUser();
  const me = user.memberId ? await getMember(user.memberId) : null;
  const m = schema.members;
  const [stats] = await db.select({
    members: sql<number>`count(*) filter (where ${m.status} = 'active')::int`,
    categories: sql<number>`count(distinct ${m.categoryId}) filter (where ${m.status} = 'active')::int`,
  }).from(m);
  const headTable = await db.select({ id: m.id, fullName: m.fullName, role: m.chapterRole, v: m.photoUpdatedAt })
    .from(m).where(and(isNotNull(m.chapterRole), eq(m.status, "active")));
  const order = ["President", "Vice President", "Treasurer"];
  headTable.sort((a, b) => order.indexOf(a.role ?? "") - order.indexOf(b.role ?? ""));
  const score = me ? completeness(me) : 0;
  const hour = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date()));
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <div className="space-y-3">
      <section className="flex items-center gap-3 rounded-[18px] bg-navy p-4 text-white">
        {me ? <Avatar memberId={me.id} name={me.fullName} hasPhoto={!!me.photoUpdatedAt} version={me.photoUpdatedAt?.getTime()} size={56} radius={14} /> : null}
        <div className="min-w-0 flex-1">
          <p className="text-xs text-white/70">{greet}</p>
          <h1 className="truncate font-display text-xl font-extrabold leading-tight">{me?.fullName ?? "Chapter admin"}</h1>
          {me && <p className="truncate text-xs text-white/70">{[me.category, me.company].filter(Boolean).join(" · ")}</p>}
        </div>
        {me && <div className="text-right"><div className="font-display text-xl font-extrabold">{score}%</div><div className="text-[10.5px] text-white/70">Profile</div></div>}
      </section>

      {me && score < 100 && (
        <Link href="/business/profile" className="card flex items-center gap-3 p-4">
          <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-brand-soft text-brand"><Icon name="edit" size={20} /></span>
          <span className="flex-1">
            <span className="block text-sm font-bold">Complete your profile</span>
            <span className="block text-xs text-mute">A full profile helps members refer you. {100 - score}% to go.</span>
            <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-brand" style={{ width: `${score}%` }} /></span>
          </span>
          <Icon name="chev" size={18} className="text-mute" />
        </Link>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Link href="/members" className="card p-3"><div className="font-display text-2xl font-extrabold text-navy">{stats.members}</div><div className="text-xs text-mute">Active members</div></Link>
        <Link href="/members" className="card p-3"><div className="font-display text-2xl font-extrabold text-navy">{stats.categories}</div><div className="text-xs text-mute">Business categories</div></Link>
      </div>

      {headTable.length > 0 && (
        <section className="card p-4">
          <h2 className="mb-3 font-display text-[15px] font-bold">Head table</h2>
          <div className="grid grid-cols-3 gap-2">
            {headTable.map((h) => (
              <Link key={h.id} href={`/members/${h.id}`} className="flex flex-col items-center text-center">
                <Avatar memberId={h.id} name={h.fullName} hasPhoto={!!h.v} version={h.v?.getTime()} size={60} radius={16} />
                <span className="mt-1.5 text-[13px] font-bold leading-tight">{h.fullName}</span>
                <span className="text-[11px] font-semibold text-brand">{h.role}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="card p-4">
        <h2 className="font-display text-[15px] font-bold">Coming to the app</h2>
        <ul className="mt-2 space-y-2 text-sm">
          {[["Your five Gives and five Asks, with Smart Matches", "Phase 2"], ["One-to-one requests and meeting outcomes", "Phase 3"], ["Leads, follow-ups and your pipeline", "Phase 4"], ["Dashboards, notifications and success stories", "Phase 5"]].map(([t, p]) => (
            <li key={t} className="flex items-start justify-between gap-3"><span>{t}</span><span className="chip flex-none bg-canvas text-mute">{p}</span></li>
          ))}
        </ul>
      </section>
    </div>
  );
}
