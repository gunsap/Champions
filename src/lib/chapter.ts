import "server-only";
import { and, asc, desc, eq, gte, isNull, lt, or, sql } from "drizzle-orm";
import type { AnyColumn } from "drizzle-orm";
import { db, schema } from "@/db";
import { istDay } from "./time";

const wm = schema.weeklyMeetings;

export async function meetingsList() {
  const today = istDay(new Date());
  const [upcoming, past] = await Promise.all([
    db.select().from(wm).where(gte(wm.meetingDate, today)).orderBy(asc(wm.meetingDate)).limit(6),
    db.select({ m: wm, present: sql<number>`(select count(*) from attendance a where a.meeting_id = ${wm.id} and a.status in ('present','late','substitute'))::int`, marked: sql<number>`(select count(*) from attendance a where a.meeting_id = ${wm.id})::int`, visitors: sql<number>`(select count(*) from visitors v where v.meeting_id = ${wm.id})::int` })
      .from(wm).where(lt(wm.meetingDate, today)).orderBy(desc(wm.meetingDate)).limit(20),
  ]);
  return { upcoming, past };
}

/** The week before a meeting (for Give/Ask updates and participation). */
export function weekBefore(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  return { from: new Date(d.getTime() - 6 * 86400000).toISOString().slice(0, 10), to: date };
}

export async function meetingSummary(meetingId: number, date: string) {
  const w = weekBefore(date);
  const [r] = (await db.execute(sql`
    select
      (select count(*) from attendance where meeting_id = ${meetingId} and status = 'present')::int as present,
      (select count(*) from attendance where meeting_id = ${meetingId} and status = 'late')::int as late,
      (select count(*) from attendance where meeting_id = ${meetingId} and status = 'substitute')::int as substitute,
      (select count(*) from attendance where meeting_id = ${meetingId} and status = 'absent')::int as absent,
      (select count(*) from attendance where meeting_id = ${meetingId} and status = 'medical')::int as medical,
      (select count(*) from visitors where meeting_id = ${meetingId})::int as visitors,
      (select count(*) from one_to_ones where status = 'completed' and (starts_at at time zone 'Asia/Kolkata')::date between ${w.from}::date and ${w.to}::date)::int as o2o,
      (select count(*) from leads where (created_at at time zone 'Asia/Kolkata')::date between ${w.from}::date and ${w.to}::date)::int as referrals,
      (select count(*) from leads where stage = 'won' and closed_at between ${w.from}::date and ${w.to}::date)::int as won,
      (select coalesce(sum(coalesce(actual_value, estimated_value)), 0) from leads where stage = 'won' and closed_at between ${w.from}::date and ${w.to}::date)::float8 as won_value,
      (select count(*) from members where status = 'active')::int as members
  `)) as unknown as Record<string, number>[];
  return r;
}

/** Gives and Asks added or changed in the week before the meeting. */
export async function weeklyGiveAskUpdates(date: string) {
  const w = weekBefore(date);
  const m = schema.members, g = schema.gives, a = schema.asks;
  const inWeek = (col: AnyColumn) => sql`(${col} at time zone 'Asia/Kolkata')::date between ${w.from}::date and ${w.to}::date`;
  const [gs, as] = await Promise.all([
    db.select({ id: g.id, title: g.title, memberId: m.id, name: m.fullName }).from(g).innerJoin(m, eq(g.memberId, m.id)).where(and(eq(g.active, true), inWeek(g.updatedAt))).orderBy(desc(g.updatedAt)).limit(20),
    db.select({ id: a.id, title: a.title, memberId: m.id, name: m.fullName }).from(a).innerJoin(m, eq(a.memberId, m.id)).where(and(eq(a.active, true), inWeek(a.updatedAt))).orderBy(desc(a.updatedAt)).limit(20),
  ]);
  return { gives: gs, asks: as };
}

export async function activeAnnouncements(limit = 20) {
  const an = schema.announcements;
  const today = istDay(new Date());
  return db.select().from(an).where(or(isNull(an.expiresOn), gte(an.expiresOn, today))).orderBy(desc(an.pinned), desc(an.createdAt)).limit(limit);
}
