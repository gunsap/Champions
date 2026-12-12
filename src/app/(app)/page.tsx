import Link from "@/components/link";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { requireUser, canManageDues } from "@/lib/auth";
import { listDues, summarise, myOpenDues } from "@/lib/dues";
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
import { myFollowUps, myLeads } from "@/lib/leads";
import { LeadCard } from "@/components/lead-card";
import { istDay, fmtDayLabel, inr } from "@/lib/time";
import { activeAnnouncements } from "@/lib/chapter";
import { engagementScores } from "@/lib/analytics";

export default async function Home() {
  const user = await requireUser();
  const m = schema.members;
  const wm = schema.weeklyMeetings;
  const todayStr = istDay(new Date());
  const id = user.memberId;
  // Every query below is independent, so they all go to the database at once
  // instead of one after another (each round trip adds delay on a phone).
  const [me, [stats], headTable, t, [chapter], anns, nextChapter, duesSummary, myDues, meetNext, meetAsk, meetWrap, fuItems, recentLeads, eng] = await Promise.all([
    id ? getMember(id) : Promise.resolve(null),
    db.select({
      members: sql<number>`count(*) filter (where ${m.status} = 'active')::int`,
      categories: sql<number>`count(distinct ${m.categoryId}) filter (where ${m.status} = 'active')::int`,
    }).from(m),
    db.select({ id: m.id, fullName: m.fullName, role: m.chapterRole, v: m.photoUpdatedAt })
      .from(m).where(and(isNotNull(m.chapterRole), eq(m.status, "active"))),
    getThresholds(),
    db.select({
      gives: sql<number>`(select count(*) from gives g join members x on x.id = g.member_id where g.active and x.status = 'active')::int`,
      asks: sql<number>`(select count(*) from asks a join members x on x.id = a.member_id where a.active and x.status = 'active')::int`,
    }).from(sql`(select 1) as one`),
    activeAnnouncements(3),
    db.select().from(wm).where(sql`${wm.meetingDate} >= ${todayStr}`).orderBy(wm.meetingDate).limit(1).then((x) => x[0]),
    canManageDues(user) ? listDues().then(summarise) : Promise.resolve(null),
    id ? myOpenDues(id) : Promise.resolve(null),
    id ? upcoming(id) : Promise.resolve([]),
    id ? awaitingMe(id) : Promise.resolve([]),
    id ? needsWrapUp(id) : Promise.resolve([]),
    id ? myFollowUps(id) : Promise.resolve([]),
    id ? myLeads(id) : Promise.resolve([]),
    id ? engagementScores(id).then((x) => x[0]) : Promise.resolve(undefined),
  ]);
  const order = ["President", "Vice President", "Treasurer"];
  headTable.sort((a, b) => order.indexOf(a.role ?? "") - order.indexOf(b.role ?? ""));
  const score = me ? completeness(me) : 0;
  const [mine, pending, unseen, slots] = me
    ? await Promise.all([myMatches(me.id, "all", t.potential), pendingIncoming(me.id), unseenMatchCount(me.id, t.potential), slotCounts(me.id)])
    : [[], 0, 0, null];
  const nextMeeting = meetNext.find((x) => x.startsAt.getTime() > Date.now());
  const dueNow = fuItems.filter((i) => i.due <= todayStr);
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

      {duesSummary && (
        <Link href="/dues" className="card flex items-center gap-3 p-3.5">
          <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-brand-soft text-brand"><Icon name="rupee" size={20} /></span>
          <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold">Dues: {inr(duesSummary.outstanding)} pending</span>
            <span className="block text-xs text-mute">{duesSummary.overdueMembers} overdue · {duesSummary.quarterMembers ? `${duesSummary.quarter.label} fee ${duesSummary.quarterPaidMembers}/${duesSummary.quarterMembers} paid` : `${duesSummary.quarter.label} fee not raised yet`}</span></span>
          <Icon name="chev" size={18} className="text-mute" />
        </Link>
      )}
      {!duesSummary && myDues && myDues.total > 0 && (
        <Link href="/dues/mine" className="card flex items-center gap-3 p-3.5">
          <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-warn-soft text-warn"><Icon name="rupee" size={20} /></span>
          <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold">{inr(myDues.total)} dues pending</span>
            <span className="block text-xs text-mute">{myDues.open.map((d) => (d.kind === "meeting_fee" ? `Meeting fee ${d.label}` : "Renewal")).join(", ")}</span></span>
          <Icon name="chev" size={18} className="text-mute" />
        </Link>
      )}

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

      {anns.length > 0 && (
        <section className="card p-4">
          <div className="flex items-center justify-between"><h2 className="flex items-center gap-2 font-display text-[15px] font-bold"><Icon name="megaphone" size={18} className="text-brand" />Announcements</h2><Link href="/announcements" className="text-sm font-bold text-brand">All</Link></div>
          <ul className="mt-2 divide-y divide-line">{anns.map((a) => (
            <li key={a.id}><Link href={`/announcements#a${a.id}`} className="block py-2"><span className="block text-sm font-bold">{a.title}</span>{a.body && <span className="block truncate text-xs text-mute">{a.body}</span>}</Link></li>
          ))}</ul>
        </section>
      )}

      {pending > 0 && (
        <Link href="/matches/requests" className="card flex items-center gap-3 border-brand/30 bg-brand-soft p-4">
          <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-brand text-white"><Icon name="hand" size={20} /></span>
          <span className="flex-1"><span className="block text-sm font-bold">{pending} connection {pending === 1 ? "request" : "requests"} waiting</span><span className="block text-xs text-mute">Members offering help or asking for an introduction</span></span>
          <Icon name="chev" size={18} className="text-mute" />
        </Link>
      )}

      {dueNow.length > 0 && (
        <section className="card p-4">
          <div className="flex items-center justify-between"><h2 className="font-display text-[15px] font-bold">Today&apos;s follow-ups</h2><Link href="/follow-ups" className="text-sm font-bold text-brand">All</Link></div>
          <ul className="mt-2 divide-y divide-line">
            {dueNow.slice(0, 4).map((i) => (
              <li key={i.key}><Link href={i.href} className="flex items-center gap-3 py-2.5">
                <span className={`chip w-[4.6rem] flex-none justify-center ${i.due < todayStr ? "bg-brand text-white" : "bg-warn-soft text-warn"}`}>{i.due < todayStr ? "Overdue" : "Today"}</span>
                <span className="min-w-0"><span className="block truncate text-sm font-bold">{i.action}</span><span className="block truncate text-xs text-mute">{i.title}</span></span>
              </Link></li>
            ))}
          </ul>
        </section>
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

      {recentLeads.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between"><h2 className="font-display text-[17px] font-extrabold">Recent opportunities</h2><Link href="/leads" className="text-sm font-bold text-brand">Pipeline</Link></div>
          <div className="grid grid-cols-2 gap-2">{recentLeads.slice(0, 2).map((r) => <LeadCard key={r.lead.id} r={r} me={me!.id} compact />)}</div>
        </section>
      )}

      <div className="grid grid-cols-3 gap-2">
        <Link href={me ? "/dashboard" : "/dashboard/chapter"} className="card flex flex-col items-center p-3 text-center"><Icon name="chart" size={20} className="text-navy" /><span className="mt-1 font-display text-lg font-extrabold text-navy">{eng ? eng.total : "—"}</span><span className="text-[11px] text-mute">{eng ? "Engagement" : "Dashboard"}</span></Link>
        <Link href="/recognition" className="card flex flex-col items-center p-3 text-center"><Icon name="star" size={20} className="text-warn" /><span className="mt-1 text-[13px] font-bold leading-tight">Awards</span><span className="text-[11px] text-mute">This month</span></Link>
        <Link href={nextChapter ? `/meetings/${nextChapter.id}` : "/meetings"} className="card flex flex-col items-center p-3 text-center"><Icon name="users" size={20} className="text-brand" /><span className="mt-1 text-[13px] font-bold leading-tight">{nextChapter ? fmtDayLabel(nextChapter.meetingDate) : "Meetings"}</span><span className="text-[11px] text-mute">{nextChapter ? "Chapter meeting" : "Weekly"}</span></Link>
      </div>

      <Link href="/stories" className="card flex items-center gap-3 p-3.5">
        <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-good-soft text-good"><Icon name="star" size={20} /></span>
        <span className="flex-1"><span className="block text-sm font-bold">Success stories</span><span className="block text-xs text-mute">Referrals that became business in our chapter</span></span>
        <Icon name="chev" size={18} className="text-mute" />
      </Link>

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

    </div>
  );
}
