import Link from "next/link";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/db";
import { getMember, completeness } from "@/lib/members";
import { Avatar } from "@/components/avatar";
import { Icon } from "@/components/icons";
import { myMatches, pendingIncoming, unseenMatchCount } from "@/lib/match-queries";
import { slotCounts } from "@/lib/gives-asks";
import { getThresholds } from "@/lib/settings";
import { MatchCard } from "@/components/match-ui";
import { upcoming, awaitingMe, needsWrapUp } from "@/lib/one-to-ones";
import { MeetingCard } from "@/components/meeting-card";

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
  const t = await getThresholds();
  const [mine, pending, unseen, slots] = me
    ? await Promise.all([myMatches(me.id, "all", t.potential), pendingIncoming(me.id), unseenMatchCount(me.id, t.potential), slotCounts(me.id)])
    : [[], 0, 0, null];
  const [meetNext, meetAsk, meetWrap] = me ? await Promise.all([upcoming(me.id), awaitingMe(me.id), needsWrapUp(me.id)]) : [[], [], []];
  const nextMeeting = meetNext.find((x) => x.startsAt.getTime() > Date.now());
  const [chapter] = await db.select({
    gives: sql<number>`(select count(*) from gives g join members x on x.id = g.member_id where g.active and x.status = 'active')::int`,
    asks: sql<number>`(select count(*) from asks a join members x on x.id = a.member_id where a.active and x.status = 'active')::int`,
  }).from(sql`(select 1) as one`);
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

      {pending > 0 && (
        <Link href="/matches/requests" className="card flex items-center gap-3 border-brand/30 bg-brand-soft p-4">
          <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-brand text-white"><Icon name="hand" size={20} /></span>
          <span className="flex-1"><span className="block text-sm font-bold">{pending} connection {pending === 1 ? "request" : "requests"} waiting</span><span className="block text-xs text-mute">Members offering help or asking for an introduction</span></span>
          <Icon name="chev" size={18} className="text-mute" />
        </Link>
      )}

      {(meetAsk.length > 0 || meetWrap.length > 0 || nextMeeting) && (
        <section className="space-y-2">
          <div className="flex items-center justify-between"><h2 className="font-display text-[17px] font-extrabold">One-to-ones</h2><Link href="/one-to-one" className="text-sm font-bold text-brand">Calendar</Link></div>
          {meetAsk.slice(0, 2).map((x) => <MeetingCard key={x.id} m={x} me={me!.id} highlight note={x.status === "proposed" ? "Reply to new time" : "Waiting for your answer"} />)}
          {meetWrap.slice(0, 2).map((x) => <MeetingCard key={x.id} m={x} me={me!.id} highlight note="Record the outcome" />)}
          {nextMeeting && <MeetingCard m={nextMeeting} me={me!.id} note="Next meeting" />}
        </section>
      )}

      {me && slots && (
        <div className="grid grid-cols-4 gap-2">
          {([["Gives", `${slots.gives.active}/5`, "/business/gives"], ["Asks", `${slots.asks.active}/5`, "/business/asks"], ["Matches", String(mine.length), "/matches"], ["New", String(unseen), "/matches"]] as const).map(([l, v, h]) => (
            <Link key={l} href={h} className="card p-2.5 text-center"><div className={`font-display text-xl font-extrabold ${l === "New" && unseen ? "text-brand" : "text-navy"}`}>{v}</div><div className="text-[11px] text-mute">{l}</div></Link>
          ))}
        </div>
      )}

      {me && slots && slots.gives.active + slots.asks.active === 0 && (
        <section className="card p-4">
          <h2 className="font-display text-[15px] font-bold">Start with your Gives and Asks</h2>
          <p className="mt-1 text-sm text-mute">Add up to five of each. Smart Matches then finds the members who can help you, and the ones you can help.</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Link href="/business/gives/new" className="btn btn-navy"><Icon name="hand" size={17} />Add a Give</Link>
            <Link href="/business/asks/new" className="btn btn-primary"><Icon name="search" size={17} />Add an Ask</Link>
          </div>
        </section>
      )}

      {mine.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between"><h2 className="font-display text-[17px] font-extrabold">Top matches</h2><Link href="/matches" className="text-sm font-bold text-brand">See all</Link></div>
          {mine.slice(0, 3).map((m) => <MatchCard key={m.id} m={m} viewer={me!.id} t={t} />)}
        </section>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Link href="/members" className="card p-3"><div className="font-display text-2xl font-extrabold text-navy">{stats.members}</div><div className="text-xs text-mute">Active members</div></Link>
        <Link href="/members" className="card p-3"><div className="font-display text-2xl font-extrabold text-navy">{stats.categories}</div><div className="text-xs text-mute">Business categories</div></Link>
        <Link href="/gives" className="card p-3"><div className="font-display text-2xl font-extrabold text-good">{chapter.gives}</div><div className="text-xs text-mute">Chapter Gives</div></Link>
        <Link href="/asks" className="card p-3"><div className="font-display text-2xl font-extrabold text-brand">{chapter.asks}</div><div className="text-xs text-mute">Chapter Asks</div></Link>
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
          {[["Leads, follow-ups and your pipeline", "Phase 4"], ["Dashboards, notifications and success stories", "Phase 5"]].map(([t, p]) => (
            <li key={t} className="flex items-start justify-between gap-3"><span>{t}</span><span className="chip flex-none bg-canvas text-mute">{p}</span></li>
          ))}
        </ul>
      </section>
    </div>
  );
}
