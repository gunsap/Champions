import "server-only";
import { and, asc, desc, eq, ilike, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db, schema } from "@/db";
import type { CurrentUser } from "./auth";
import { notify } from "./notify";
import { istDay } from "./time";

const l = schema.leads, f = schema.followUps, a = schema.leadActivities;
const owner = alias(schema.members, "owner"), ref = alias(schema.members, "ref");

export const STAGES = ["generated", "contacted", "qualified", "meeting", "proposal", "won", "lost"] as const;
export type Stage = (typeof STAGES)[number];
export const OPEN_STAGES = STAGES.slice(0, 5);
export const stageIndex = (s: string) => Math.min(STAGES.indexOf(s as Stage), 5); // lost does not count as progress
export const STAGE_LABEL: Record<string, string> = {
  generated: "Lead generated", contacted: "Contacted", qualified: "Qualified", meeting: "Meeting / discussion",
  proposal: "Proposal / negotiation", won: "Won", lost: "Lost",
};
export const STAGE_SHORT: Record<string, string> = {
  generated: "New", contacted: "Contacted", qualified: "Qualified", meeting: "Meeting", proposal: "Negotiation", won: "Won", lost: "Lost",
};
export const SOURCE_LABEL: Record<string, string> = {
  match: "Give/Ask match", one_to_one: "One-to-one", member_referral: "Member referral", external_referral: "External referral", other: "Other",
};
export const leadCode = (id: number) => `L-${String(id).padStart(4, "0")}`;

const cols = {
  lead: l,
  owner: { id: owner.id, name: owner.fullName, photoAt: owner.photoUpdatedAt },
  referrer: { id: ref.id, name: ref.fullName, photoAt: ref.photoUpdatedAt },
  nextDue: sql<string | null>`(select min(due_date)::text from follow_ups x where x.lead_id = ${l.id} and x.done_at is null)`,
};
function base() {
  return db.select(cols).from(l).innerJoin(owner, eq(l.ownerMemberId, owner.id)).leftJoin(ref, eq(l.referringMemberId, ref.id));
}
export type LeadRow = Awaited<ReturnType<typeof myLeads>>[number];

/** Visible to the member receiving the business, the referrer, its creator, the head table and the admin. */
export function canSeeLead(user: CurrentUser, lead: { ownerMemberId: number; referringMemberId: number | null; createdByMemberId: number | null }) {
  if (user.role === "admin" || user.role === "leadership") return true;
  return !!user.memberId && [lead.ownerMemberId, lead.referringMemberId, lead.createdByMemberId].includes(user.memberId);
}
/** The two members involved (and the creator) work the lead; the admin can correct it. The head table only reads. */
export function canEditLead(user: CurrentUser, lead: { ownerMemberId: number; referringMemberId: number | null; createdByMemberId: number | null }) {
  if (user.role === "admin") return true;
  return !!user.memberId && [lead.ownerMemberId, lead.referringMemberId, lead.createdByMemberId].includes(user.memberId);
}

export async function getLead(id: number) {
  return (await base().where(eq(l.id, id)).limit(1))[0] ?? null;
}

const involves = (memberId: number) => or(eq(l.ownerMemberId, memberId), eq(l.referringMemberId, memberId), eq(l.createdByMemberId, memberId));

export async function myLeads(memberId: number) {
  return base().where(involves(memberId)).orderBy(desc(l.updatedAt));
}

export async function listLeads(opts: { scope: "mine" | "referred" | "all"; memberId: number | null; q?: string }) {
  const who = opts.scope === "all" ? undefined
    : opts.scope === "referred" ? and(eq(l.referringMemberId, opts.memberId!), sql`${l.ownerMemberId} <> ${opts.memberId!}`)
    : eq(l.ownerMemberId, opts.memberId!);
  const q = opts.q?.trim() ? or(ilike(l.title, `%${opts.q.trim()}%`), ilike(l.customerName, `%${opts.q.trim()}%`), ilike(owner.fullName, `%${opts.q.trim()}%`)) : undefined;
  return base().where(and(who, q)).orderBy(desc(l.updatedAt));
}

export async function leadsForMeeting(meetingId: number) {
  return base().where(eq(l.oneToOneId, meetingId)).orderBy(desc(l.createdAt));
}

export async function activitiesFor(leadId: number) {
  const m = schema.members;
  return db.select({ act: a, who: m.fullName }).from(a).leftJoin(m, eq(a.memberId, m.id)).where(eq(a.leadId, leadId)).orderBy(desc(a.createdAt), desc(a.id));
}

export async function followUpsFor(leadId: number) {
  const m = schema.members;
  return db.select({ fu: f, who: m.fullName }).from(f).innerJoin(m, eq(f.memberId, m.id)).where(eq(f.leadId, leadId))
    .orderBy(sql`${f.doneAt} is not null`, asc(f.dueDate));
}

/* ---------- conversion numbers ---------- */
/**
 * Pipeline numbers for one member (as receiver of the business) or the chapter.
 * The funnel counts each lead once, at the furthest stage it ever reached, so a lead that
 * was qualified and then lost still counts as qualified. Won value uses the actual value when given.
 */
export async function pipelineStats(memberId: number | null, range?: { from?: string; to?: string }) {
  const where = and(
    memberId ? eq(l.ownerMemberId, memberId) : undefined,
    range?.from ? sql`${l.createdAt} >= ${range.from}::date` : undefined,
    range?.to ? sql`${l.createdAt} < (${range.to}::date + 1)` : undefined,
  );
  const [s] = await db.select({
    total: sql<number>`count(*)::int`,
    open: sql<number>`count(*) filter (where ${l.stage} not in ('won','lost'))::int`,
    contacted: sql<number>`count(*) filter (where ${l.furthestStage} >= 1)::int`,
    qualified: sql<number>`count(*) filter (where ${l.furthestStage} >= 2)::int`,
    meeting: sql<number>`count(*) filter (where ${l.furthestStage} >= 3)::int`,
    negotiation: sql<number>`count(*) filter (where ${l.furthestStage} >= 4)::int`,
    won: sql<number>`count(*) filter (where ${l.stage} = 'won')::int`,
    lost: sql<number>`count(*) filter (where ${l.stage} = 'lost')::int`,
    pipelineValue: sql<number>`coalesce(sum(${l.estimatedValue}) filter (where ${l.stage} not in ('won','lost')), 0)::float8`,
    weightedValue: sql<number>`coalesce(sum(${l.estimatedValue} * coalesce(${l.probability}, 50) / 100.0) filter (where ${l.stage} not in ('won','lost')), 0)::float8`,
    wonValue: sql<number>`coalesce(sum(coalesce(${l.actualValue}, ${l.estimatedValue})) filter (where ${l.stage} = 'won'), 0)::float8`,
    customers: sql<number>`count(distinct lower(trim(${l.customerName})))::int`,
    wonCustomers: sql<number>`count(distinct lower(trim(${l.customerName}))) filter (where ${l.stage} = 'won')::int`,
  }).from(l).where(where);
  const byStage = await db.select({ stage: l.stage, n: sql<number>`count(*)::int` }).from(l).where(where).groupBy(l.stage);
  const closed = s.won + s.lost;
  return { ...s, winRate: closed ? Math.round((s.won / closed) * 100) : 0, byStage: Object.fromEntries(byStage.map((r) => [r.stage, r.n])) as Record<string, number> };
}

/* ---------- follow-up centre ---------- */
export type FollowItem = {
  key: string; kind: "lead" | "meeting"; id: number; due: string; action: string; title: string; sub: string; href: string;
};

/** Open follow-ups for one member: lead follow-ups plus follow-up dates from their one-to-one outcomes. */
export async function myFollowUps(memberId: number): Promise<FollowItem[]> {
  const leadRows = await db.select({ id: f.id, due: f.dueDate, action: f.action, leadId: l.id, title: l.title, customer: l.customerName })
    .from(f).innerJoin(l, eq(f.leadId, l.id)).where(and(eq(f.memberId, memberId), isNull(f.doneAt))).orderBy(asc(f.dueDate));
  const mo = schema.meetingOutcomes, o = schema.oneToOnes, m = schema.members;
  const other = alias(m, "other_m");
  const meetRows = await db.select({ id: mo.id, due: mo.nextFollowUp, action: mo.nextAction, meetingId: o.id, otherName: other.fullName })
    .from(mo).innerJoin(o, eq(mo.oneToOneId, o.id))
    .innerJoin(other, sql`${other.id} = case when ${o.requesterId} = ${memberId} then ${o.inviteeId} else ${o.requesterId} end`)
    .where(and(eq(mo.memberId, memberId), sql`${mo.nextFollowUp} is not null`, isNull(mo.followUpDoneAt)));
  return [
    ...leadRows.map((r) => ({ key: `l${r.id}`, kind: "lead" as const, id: r.id, due: r.due, action: r.action, title: r.title, sub: r.customer, href: `/leads/${r.leadId}` })),
    ...meetRows.map((r) => ({ key: `m${r.id}`, kind: "meeting" as const, id: r.id, due: r.due!, action: r.action ?? "Follow up after your one-to-one", title: `One-to-one with ${r.otherName}`, sub: "Meeting follow-up", href: `/one-to-one/${r.meetingId}` })),
  ].sort((x, y) => x.due.localeCompare(y.due));
}

export async function followUpCounts(memberId: number) {
  const today = istDay(new Date());
  const items = await myFollowUps(memberId);
  return { overdue: items.filter((i) => i.due < today).length, today: items.filter((i) => i.due === today).length, total: items.length };
}

/** One in-app notification per lead follow-up when it falls due (run lazily when the member opens the app). */
export async function runFollowUpReminders(memberId: number) {
  const today = istDay(new Date());
  const due = await db.select({ id: f.id, action: f.action, leadId: f.leadId, title: l.title }).from(f).innerJoin(l, eq(f.leadId, l.id))
    .where(and(eq(f.memberId, memberId), isNull(f.doneAt), isNull(f.notifiedAt), lte(f.dueDate, today)));
  if (!due.length) return;
  const claimed = await db.update(f).set({ notifiedAt: new Date() }).where(and(inArray(f.id, due.map((d) => d.id)), isNull(f.notifiedAt))).returning({ id: f.id });
  const ids = new Set(claimed.map((c) => c.id));
  for (const d of due.filter((x) => ids.has(x.id))) await notify(memberId, "follow_up_due", `Follow-up due: ${d.action}`, d.title, `/leads/${d.leadId}`);
}
