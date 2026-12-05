import "server-only";
import { and, asc, desc, eq, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db, schema } from "@/db";
import { notify } from "./notify";
import { fmtWhen } from "./time";

const o = schema.oneToOnes, c = schema.categories, co = schema.companies;
const rq = alias(schema.members, "rq"), iv = alias(schema.members, "iv");
const rc = alias(c, "rc"), ic = alias(c, "ic"), rco = alias(co, "rco"), ico = alias(co, "ico");

const cols = {
  id: o.id, startsAt: o.startsAt, durationMin: o.durationMin, mode: o.mode, location: o.location, meetingLink: o.meetingLink,
  agenda: o.agenda, expectedOpportunity: o.expectedOpportunity, notes: o.notes, status: o.status, proposedById: o.proposedById,
  proposalNote: o.proposalNote, matchId: o.matchId, cancelledById: o.cancelledById, cancelReason: o.cancelReason,
  completedAt: o.completedAt, createdAt: o.createdAt,
  requester: { id: rq.id, name: rq.fullName, category: rc.name, company: rco.name, photoAt: rq.photoUpdatedAt, mobile: rq.mobile },
  invitee: { id: iv.id, name: iv.fullName, category: ic.name, company: ico.name, photoAt: iv.photoUpdatedAt, mobile: iv.mobile },
  outcomes: sql<number>`(select count(*) from meeting_outcomes mo where mo.one_to_one_id = ${o.id})::int`,
  leads: sql<number>`(select count(*) from leads l where l.one_to_one_id = ${o.id})::int`,
};

function base() {
  return db.select(cols).from(o)
    .innerJoin(rq, eq(o.requesterId, rq.id)).innerJoin(iv, eq(o.inviteeId, iv.id))
    .leftJoin(rc, eq(rq.categoryId, rc.id)).leftJoin(rco, eq(rq.companyId, rco.id))
    .leftJoin(ic, eq(iv.categoryId, ic.id)).leftJoin(ico, eq(iv.companyId, ico.id));
}
export type Meeting = NonNullable<Awaited<ReturnType<typeof getMeeting>>>;

const mine = (memberId: number) => or(eq(o.requesterId, memberId), eq(o.inviteeId, memberId));

export async function getMeeting(id: number) {
  return (await base().where(eq(o.id, id)).limit(1))[0] ?? null;
}

/** Requests and proposals waiting for this member's answer. */
export async function awaitingMe(memberId: number) {
  return base().where(or(
    and(eq(o.status, "requested"), eq(o.inviteeId, memberId)),
    and(eq(o.status, "proposed"), mine(memberId), sql`${o.proposedById} <> ${memberId}`),
  )).orderBy(asc(o.startsAt));
}

/** Requests and proposals this member sent that the other person has not answered. */
export async function awaitingThem(memberId: number) {
  return base().where(or(
    and(eq(o.status, "requested"), eq(o.requesterId, memberId)),
    and(eq(o.status, "proposed"), eq(o.proposedById, memberId)),
  )).orderBy(asc(o.startsAt));
}

export async function upcoming(memberId: number) {
  return base().where(and(mine(memberId), eq(o.status, "confirmed"), gte(o.startsAt, sql`now() - interval '6 hours'`))).orderBy(asc(o.startsAt));
}

/** Confirmed meetings whose time has passed but nobody marked them done. */
export async function needsWrapUp(memberId: number) {
  return base().where(and(mine(memberId), eq(o.status, "confirmed"), lte(o.startsAt, sql`now()`))).orderBy(desc(o.startsAt));
}

export async function history(memberId: number) {
  return base().where(and(mine(memberId), inArray(o.status, ["completed", "cancelled", "declined"]))).orderBy(desc(o.startsAt)).limit(60);
}

/** All meetings in a month window, for the calendar (India dates). */
export async function inRange(memberId: number | null, from: Date, to: Date) {
  return base().where(and(memberId ? mine(memberId) : undefined, gte(o.startsAt, from), lte(o.startsAt, to), inArray(o.status, ["requested", "proposed", "confirmed", "completed"])))
    .orderBy(asc(o.startsAt));
}

export async function stats(memberId: number | null) {
  const where = memberId ? mine(memberId) : undefined;
  const [s] = await db.select({
    total: sql<number>`count(*)::int`,
    scheduled: sql<number>`count(*) filter (where ${o.status} = 'confirmed' and ${o.startsAt} >= now())::int`,
    completed: sql<number>`count(*) filter (where ${o.status} = 'completed')::int`,
    pending: sql<number>`count(*) filter (where ${o.status} in ('requested','proposed'))::int`,
    cancelled: sql<number>`count(*) filter (where ${o.status} in ('cancelled','declined'))::int`,
    withLeads: sql<number>`count(*) filter (where ${o.status} = 'completed' and exists (select 1 from leads l where l.one_to_one_id = ${o.id}))::int`,
  }).from(o).where(where);
  return { ...s, conversion: s.completed ? Math.round((s.withLeads / s.completed) * 100) : 0 };
}

/** Leadership: completed and scheduled one-to-ones per active member. */
export async function byMember() {
  const m = schema.members;
  return db.select({
    id: m.id, name: m.fullName, photoAt: m.photoUpdatedAt,
    completed: sql<number>`(select count(*) from one_to_ones x where x.status = 'completed' and (x.requester_id = ${m.id} or x.invitee_id = ${m.id}))::int`,
    scheduled: sql<number>`(select count(*) from one_to_ones x where x.status = 'confirmed' and x.starts_at >= now() and (x.requester_id = ${m.id} or x.invitee_id = ${m.id}))::int`,
    leads: sql<number>`(select count(*) from leads l where l.one_to_one_id is not null and (l.owner_member_id = ${m.id} or l.referring_member_id = ${m.id}))::int`,
  }).from(m).where(eq(m.status, "active")).orderBy(sql`3 desc`, sql`4 desc`, asc(m.fullName));
}

/** An open (unanswered or confirmed and upcoming) meeting between the two members, if any. */
export async function openBetween(a: number, b: number) {
  return (await db.select({ id: o.id, status: o.status }).from(o).where(and(
    or(and(eq(o.requesterId, a), eq(o.inviteeId, b)), and(eq(o.requesterId, b), eq(o.inviteeId, a))),
    or(inArray(o.status, ["requested", "proposed"]), and(eq(o.status, "confirmed"), gte(o.startsAt, sql`now()`))),
  )).limit(1))[0] ?? null;
}

/**
 * In-app reminders, run lazily when a member opens the app (no background jobs needed):
 * one reminder within 24 hours of a confirmed meeting, and one nudge to record the outcome after it.
 */
export async function runDueReminders(memberId: number) {
  const due = await db.select({ id: o.id, startsAt: o.startsAt, requesterId: o.requesterId, inviteeId: o.inviteeId, reminderSentAt: o.reminderSentAt, outcomeNudgedAt: o.outcomeNudgedAt, status: o.status })
    .from(o).where(and(mine(memberId), inArray(o.status, ["confirmed", "completed"]),
      or(and(eq(o.status, "confirmed"), isNull(o.reminderSentAt), lte(o.startsAt, sql`now() + interval '24 hours'`), gte(o.startsAt, sql`now()`)),
        and(isNull(o.outcomeNudgedAt), lte(o.startsAt, sql`now() - interval '1 hour'`), gte(o.startsAt, sql`now() - interval '14 days'`), sql`(select count(*) from meeting_outcomes mo where mo.one_to_one_id = ${o.id}) < 2`))));
  if (!due.length) return;
  const m = schema.members;
  const names = new Map((await db.select({ id: m.id, name: m.fullName }).from(m)
    .where(inArray(m.id, [...new Set(due.flatMap((d) => [d.requesterId, d.inviteeId]))]))).map((r) => [r.id, r.name]));
  for (const d of due) {
    const pair = [d.requesterId, d.inviteeId] as const;
    if (d.status === "confirmed" && !d.reminderSentAt && d.startsAt.getTime() > Date.now()) {
      const [claimed] = await db.update(o).set({ reminderSentAt: new Date() }).where(and(eq(o.id, d.id), isNull(o.reminderSentAt))).returning({ id: o.id });
      if (claimed) for (const who of pair) await notify(who, "o2o_reminder", `One-to-one with ${names.get(who === d.requesterId ? d.inviteeId : d.requesterId)} soon`, fmtWhen(d.startsAt), `/one-to-one/${d.id}`);
    } else if (!d.outcomeNudgedAt && d.startsAt.getTime() < Date.now() - 3600000) {
      const [claimed] = await db.update(o).set({ outcomeNudgedAt: new Date() }).where(and(eq(o.id, d.id), isNull(o.outcomeNudgedAt))).returning({ id: o.id });
      if (claimed) for (const who of pair) await notify(who, "o2o_outcome", `How did your one-to-one with ${names.get(who === d.requesterId ? d.inviteeId : d.requesterId)} go?`, "Record the outcome while it's fresh.", `/one-to-one/${d.id}`);
    }
  }
}

export async function outcomesFor(meetingId: number) {
  return db.select().from(schema.meetingOutcomes).where(eq(schema.meetingOutcomes.oneToOneId, meetingId));
}

/* ---------- double-booking checks ---------- */
const BUSY = ["requested", "proposed", "confirmed"] as const;
export type Clash = { meetingId: number; memberId: number; memberName: string; withName: string; startsAt: Date; durationMin: number };

/** Busy one-to-ones (pending or confirmed) of these members that overlap the given slot. */
export async function findClashes(memberIds: number[], startsAt: Date, durationMin: number, excludeId?: number, statuses: readonly ("requested" | "proposed" | "confirmed")[] = BUSY): Promise<Clash[]> {
  const end = new Date(startsAt.getTime() + durationMin * 60000);
  const rows = await db.select({ id: o.id, rqId: rq.id, rqName: rq.fullName, ivId: iv.id, ivName: iv.fullName, startsAt: o.startsAt, durationMin: o.durationMin })
    .from(o).innerJoin(rq, eq(o.requesterId, rq.id)).innerJoin(iv, eq(o.inviteeId, iv.id))
    .where(and(
      inArray(o.status, [...statuses]),
      or(inArray(o.requesterId, memberIds), inArray(o.inviteeId, memberIds)),
      sql`${o.startsAt} < ${end.toISOString()}::timestamptz`,
      sql`${o.startsAt} + make_interval(mins => ${o.durationMin}) > ${startsAt.toISOString()}::timestamptz`,
      excludeId ? sql`${o.id} <> ${excludeId}` : undefined,
    ))
    .orderBy(asc(o.startsAt));
  const out: Clash[] = [];
  for (const r of rows) for (const id of memberIds) {
    if (r.rqId === id) out.push({ meetingId: r.id, memberId: id, memberName: r.rqName, withName: r.ivName, startsAt: r.startsAt, durationMin: r.durationMin });
    else if (r.ivId === id) out.push({ meetingId: r.id, memberId: id, memberName: r.ivName, withName: r.rqName, startsAt: r.startsAt, durationMin: r.durationMin });
  }
  return out;
}

/** The next free slots (Mon–Sat, 9 am–7 pm India time, half-hourly) for all these members, from the asked day on. */
export async function freeSlots(memberIds: number[], fromDate: string, durationMin: number, excludeId?: number, count = 4) {
  const startDay = new Date(`${fromDate}T00:00:00+05:30`);
  const horizon = new Date(startDay.getTime() + 15 * 86400000);
  const busy = await db.select({ s: o.startsAt, d: o.durationMin }).from(o).where(and(
    inArray(o.status, [...BUSY]), or(inArray(o.requesterId, memberIds), inArray(o.inviteeId, memberIds)),
    sql`${o.startsAt} < ${horizon.toISOString()}::timestamptz`, sql`${o.startsAt} > ${new Date(startDay.getTime() - 86400000).toISOString()}::timestamptz`,
    excludeId ? sql`${o.id} <> ${excludeId}` : undefined));
  const slots: { date: string; time: string; label: string }[] = [];
  const earliest = Date.now() + 30 * 60000;
  for (let day = 0; day < 14 && slots.length < count; day++) {
    const d = new Date(startDay.getTime() + day * 86400000 + 12 * 3600000);
    const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
    if (new Date(`${date}T12:00:00+05:30`).getUTCDay() === 0) continue; // Sunday
    let perDay = 0;
    for (let mins = 9 * 60; mins + durationMin <= 19 * 60 && slots.length < count && perDay < 2; mins += 30) {
      const time = `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
      const s = new Date(`${date}T${time}:00+05:30`);
      if (s.getTime() < earliest) continue;
      const e = s.getTime() + durationMin * 60000;
      if (busy.some((b) => b.s.getTime() < e && b.s.getTime() + b.d * 60000 > s.getTime())) continue;
      slots.push({ date, time, label: fmtWhen(s) });
      perDay++;
      mins += 60; // spread suggestions through the day
    }
  }
  return slots;
}
