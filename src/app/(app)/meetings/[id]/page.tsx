import Link from "@/components/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { requireUser, isLeadership } from "@/lib/auth";
import { db, schema } from "@/db";
import { meetingSummary, weeklyGiveAskUpdates, activeAnnouncements } from "@/lib/chapter";
import { removeVisitorAction } from "@/app/actions/chapter";
import { fmtDayLabel, inr } from "@/lib/time";
import { formatMobile } from "@/lib/members";
import { AttendanceForm, VisitorForm } from "@/components/chapter-forms";
import { Icon } from "@/components/icons";

export default async function MeetingPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const lead = isLeadership(user);
  const id = Number((await params).id);
  const [m] = Number.isInteger(id) ? await db.select().from(schema.weeklyMeetings).where(eq(schema.weeklyMeetings.id, id)).limit(1) : [];
  if (!m) notFound();
  const mm = schema.members;
  const inviter = alias(mm, "inviter");
  const [s, ga, anns, members, marks, vis] = await Promise.all([
    meetingSummary(id, m.meetingDate), weeklyGiveAskUpdates(m.meetingDate), activeAnnouncements(5),
    db.select({ id: mm.id, name: mm.fullName }).from(mm).where(eq(mm.status, "active")).orderBy(asc(mm.fullName)),
    db.select().from(schema.attendance).where(eq(schema.attendance.meetingId, id)),
    db.select({ v: schema.visitors, by: inviter.fullName, byId: inviter.id }).from(schema.visitors).leftJoin(inviter, eq(schema.visitors.invitedByMemberId, inviter.id)).where(eq(schema.visitors.meetingId, id)).orderBy(asc(schema.visitors.createdAt)),
  ]);
  const myMark = marks.find((x) => x.memberId === user.memberId)?.status;
  const attended = s.present + s.late + s.substitute;
  const marked = attended + s.absent + s.medical;
  return (
    <div className="space-y-3">
      <Link href="/meetings" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />Weekly meetings</Link>
      <section className="card overflow-hidden">
        <div className="bg-navy p-4 text-white">
          <div className="flex items-center justify-between"><span className="text-xs text-white/70">Chapter meeting</span>{lead && <Link href={`/meetings/${id}/edit`} className="text-xs font-bold underline">Edit</Link>}</div>
          <p className="mt-1 font-display text-xl font-extrabold">{fmtDayLabel(m.meetingDate)}</p>
          {m.theme && <p className="text-sm text-white/80">{m.theme}</p>}
          {myMark && <span className="chip mt-2 bg-white/15 capitalize text-white">You: {myMark}</span>}
        </div>
        {m.agenda && <div className="p-4"><h2 className="text-xs font-semibold text-mute">Agenda</h2><p className="mt-1 whitespace-pre-line text-sm">{m.agenda}</p></div>}
        {m.notes && <div className="border-t border-line p-4"><h2 className="text-xs font-semibold text-mute">Notes</h2><p className="mt-1 whitespace-pre-line text-sm">{m.notes}</p></div>}
      </section>

      <section className="card p-4">
        <h2 className="font-display text-[15px] font-bold">Participation</h2>
        <div className="mt-3 grid grid-cols-4 gap-2 text-center">
          {[["Attended", marked ? `${attended}/${s.members}` : "–"], ["Substitutes", s.substitute], ["Absent", s.absent], ["Visitors", s.visitors], ["1-2-1s", s.o2o], ["Referrals", s.referrals], ["Won", s.won], ["Won value", s.won_value ? inr(s.won_value) : "–"]].map(([l, v]) => (
            <div key={String(l)}><div className="font-display text-lg font-extrabold leading-tight text-navy">{v}</div><div className="text-[10.5px] text-mute">{l}</div></div>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-mute">One-to-ones, referrals and wins are for the 7 days up to this meeting.</p>
      </section>

      <section className="card p-4">
        <h2 className="font-display text-[15px] font-bold">This week&apos;s Give and Ask updates</h2>
        {ga.gives.length + ga.asks.length === 0 ? <p className="mt-1 text-sm text-mute">No new or updated Gives or Asks this week.</p> : (
          <ul className="mt-2 space-y-1.5 text-sm">
            {ga.gives.map((g) => <li key={`g${g.id}`} className="flex gap-2"><span className="chip flex-none bg-good-soft text-good">Give</span><span><b>{g.name}:</b> {g.title}</span></li>)}
            {ga.asks.map((a) => <li key={`a${a.id}`} className="flex gap-2"><span className="chip flex-none bg-brand-soft text-brand">Ask</span><span><b>{a.name}:</b> {a.title}</span></li>)}
          </ul>
        )}
      </section>

      {anns.length > 0 && (
        <section className="card p-4">
          <div className="flex items-center justify-between"><h2 className="font-display text-[15px] font-bold">Announcements</h2><Link href="/announcements" className="text-xs font-bold text-brand">All</Link></div>
          <ul className="mt-2 space-y-2 text-sm">{anns.map((a) => <li key={a.id}><b>{a.title}</b>{a.body && <span className="block text-mute">{a.body}</span>}</li>)}</ul>
        </section>
      )}

      <section className="card space-y-3 p-4">
        <h2 className="font-display text-[15px] font-bold">Visitors ({vis.length})</h2>
        {vis.length > 0 && (
          <ul className="divide-y divide-line">{vis.map(({ v, by, byId }) => (
            <li key={v.id} className="flex items-center gap-2 py-2 text-sm">
              <span className="min-w-0 flex-1"><b>{v.name}</b>{v.business && <span className="text-mute"> · {v.business}</span>}<span className="block text-xs text-mute">{by ? `Invited by ${by}` : ""}{v.mobile && (lead || byId === user.memberId) ? ` · ${formatMobile(v.mobile)}` : ""}</span></span>
              {(lead || byId === user.memberId) && <form action={removeVisitorAction}><input type="hidden" name="id" value={v.id} /><button aria-label={`Remove ${v.name}`} className="flex h-8 w-8 items-center justify-center rounded-lg bg-canvas text-mute"><Icon name="x" size={15} /></button></form>}
            </li>
          ))}</ul>
        )}
        {(lead || user.memberId) && <VisitorForm meetingId={id} members={members} lead={lead} />}
      </section>

      {lead && (
        <section className="card space-y-2 p-4">
          <h2 className="font-display text-[15px] font-bold">Attendance</h2>
          <AttendanceForm meetingId={id} members={members} marks={Object.fromEntries(marks.map((x) => [x.memberId, x.status]))} />
        </section>
      )}
    </div>
  );
}
