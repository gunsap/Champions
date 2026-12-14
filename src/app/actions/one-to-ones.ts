"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { requireUser, normaliseMobile } from "@/lib/auth";
import { notify } from "@/lib/notify";
import { audit } from "@/lib/audit";
import { openBetween, findClashes, freeSlots } from "@/lib/one-to-ones";
import { fromIst, fmtWhen, fmtTime, istDay } from "@/lib/time";

/** Describes a double booking for the pop-up, with free times that suit both members. */
async function clashInfo(viewer: number, members: number[], startsAt: Date, durationMin: number, excludeId?: number): Promise<ClashInfo | null> {
  const clashes = await findClashes(members, startsAt, durationMin, excludeId);
  if (!clashes.length) return null;
  const lines = clashes.map((c) => `${c.memberId === viewer ? "You have" : `${c.memberName.split(" ")[0]} has`} a one-to-one with ${c.withName} at ${fmtTime(c.startsAt)}–${fmtTime(new Date(c.startsAt.getTime() + c.durationMin * 60000))}`);
  const slots = await freeSlots(members, istDay(startsAt), durationMin, excludeId);
  return { title: `${fmtWhen(startsAt)} is already booked`, lines: [...new Set(lines)], slots };
}

const ACCEPT_GRACE_MS = 24 * 3600000;
export type ClashInfo = { title: string; lines: string[]; slots: { date: string; time: string; label: string }[] };
export type O2OState = { error?: string; fieldErrors?: Record<string, string>; clash?: ClashInfo } | undefined;
const o = schema.oneToOnes, mt = schema.matches;
const opt = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters.`).optional().transform((v) => (v ? v : null));

async function nameOf(id: number) {
  return (await db.select({ n: schema.members.fullName }).from(schema.members).where(eq(schema.members.id, id)).limit(1))[0]?.n ?? "A member";
}
async function loadParty(id: number, memberId: number | null) {
  const [m] = await db.select().from(o).where(eq(o.id, id)).limit(1);
  if (!m || !memberId || (m.requesterId !== memberId && m.inviteeId !== memberId)) return null;
  return { m, other: m.requesterId === memberId ? m.inviteeId : m.requesterId };
}
/** Moves the linked match forward, never backward. */
async function advanceMatch(matchId: number | null, status: "one_to_one_scheduled" | "one_to_one_completed" | "opportunity_created") {
  if (!matchId) return;
  const order = ["new", "viewed", "interested", "connection_requested", "accepted", "one_to_one_scheduled", "one_to_one_completed", "opportunity_created"] as const;
  const earlier = order.slice(0, order.indexOf(status));
  await db.update(mt).set({ status, updatedAt: new Date() }).where(and(eq(mt.id, matchId), inArray(mt.status, [...earlier])));
}
function errors(issues: z.core.$ZodIssue[]) {
  const fieldErrors: Record<string, string> = {};
  for (const i of issues) fieldErrors[String(i.path[0])] ??= i.message;
  return { error: "Please check the highlighted fields.", fieldErrors };
}

/* ---------- request ---------- */
const requestSchema = z.object({
  withId: z.coerce.number().int().positive("Choose who to meet."),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date."),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Pick a time."),
  durationMin: z.coerce.number().int().min(15).max(240).default(45),
  mode: z.enum(["physical", "online"]),
  location: opt(200), meetingLink: opt(300), agenda: opt(600), expectedOpportunity: opt(400),
  matchId: z.string().optional().transform((v) => (v ? Number(v) : null)),
});

export async function requestMeetingAction(_: O2OState, form: FormData): Promise<O2OState> {
  const user = await requireUser();
  const me = user.memberId;
  if (!me) return { error: "Your login is not linked to a member profile yet." };
  const p = requestSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return errors(p.error.issues);
  const d = p.data;
  const startsAt = fromIst(d.date, d.time);
  if (!startsAt) return { error: "Check the date and time.", fieldErrors: { date: "Check the date and time." } };
  if (startsAt.getTime() < Date.now() - 5 * 60000) return { error: "Pick a time in the future.", fieldErrors: { date: "Pick a time in the future." } };
  if (d.withId === me) return { error: "Choose another member." };
  if (d.mode === "physical" && !d.location) return { error: "Add a place to meet.", fieldErrors: { location: "Add a place to meet." } };
  if (d.meetingLink && !/^https?:\/\//i.test(d.meetingLink)) return { error: "Meeting links start with https://", fieldErrors: { meetingLink: "Start with https://" } };
  const [other] = await db.select({ id: schema.members.id, name: schema.members.fullName, status: schema.members.status, userId: schema.members.userId })
    .from(schema.members).where(eq(schema.members.id, d.withId)).limit(1);
  if (!other || other.status !== "active") return { error: "That member is not active." };
  if (!other.userId) return { error: `${other.name} doesn't have a login yet, so they couldn't answer. Ask the chapter admin to create one.` };
  const open = await openBetween(me, d.withId);
  if (open) redirect(`/one-to-one/${open.id}?existing=1`);
  const clash = await clashInfo(me, [me, d.withId], startsAt, d.durationMin);
  if (clash) return { error: "That time clashes with another one-to-one. Pick a different time.", clash };
  let matchId = d.matchId;
  if (matchId) {
    const [m] = await db.select({ g: mt.giverMemberId, a: mt.askerMemberId }).from(mt).where(eq(mt.id, matchId)).limit(1);
    if (!m || ![m.g, m.a].includes(me) || ![m.g, m.a].includes(d.withId)) matchId = null;
  }
  const [row] = await db.insert(o).values({
    requesterId: me, inviteeId: d.withId, startsAt, durationMin: d.durationMin, mode: d.mode,
    location: d.location, meetingLink: d.meetingLink, agenda: d.agenda, expectedOpportunity: d.expectedOpportunity, matchId,
  }).returning({ id: o.id });
  await notify(d.withId, "o2o_request", `${await nameOf(me)} requested a one-to-one`, `${fmtWhen(startsAt)}${d.agenda ? ` · ${d.agenda}` : ""}`, `/one-to-one/${row.id}`);
  await audit(user.id, "o2o_requested", "one_to_one", row.id, { with: d.withId, matchId });
  revalidatePath("/", "layout");
  redirect(`/one-to-one/${row.id}`);
}

/* ---------- answer: accept / decline ---------- */
/** A request can still be accepted until a day after its start, so a late reply (or a meeting that happened anyway) isn't lost. */
function canStillAccept(startsAt: Date) {
  return startsAt.getTime() > Date.now() - ACCEPT_GRACE_MS;
}
async function answer(form: FormData, accept: boolean) {
  const user = await requireUser();
  const id = Number(form.get("id"));
  const party = await loadParty(id, user.memberId);
  if (!party) redirect("/one-to-one");
  const { m, other } = party;
  const mayAnswer = (m.status === "requested" && m.inviteeId === user.memberId) || (m.status === "proposed" && m.proposedById !== user.memberId);
  if (!mayAnswer) redirect(`/one-to-one/${id}?err=answered`);
  if (accept && !canStillAccept(m.startsAt)) redirect(`/one-to-one/${id}?err=late`);
  if (accept && (await findClashes([m.requesterId, m.inviteeId], m.startsAt, m.durationMin, id, ["confirmed"])).length) redirect(`/one-to-one/${id}?clash=1`);
  await db.update(o).set({ status: accept ? "confirmed" : "declined", updatedAt: new Date(), reminderSentAt: null }).where(eq(o.id, id));
  if (accept) await advanceMatch(m.matchId, "one_to_one_scheduled");
  const me = await nameOf(user.memberId!);
  await notify(other, accept ? "o2o_confirmed" : "o2o_declined", accept ? `${me} confirmed your one-to-one` : `${me} can't meet this time`, accept ? fmtWhen(m.startsAt) : null, `/one-to-one/${id}`);
  await audit(user.id, accept ? "o2o_confirmed" : "o2o_declined", "one_to_one", id);
  revalidatePath("/", "layout");
}
export async function acceptMeetingAction(form: FormData) { await answer(form, true); }
export async function declineMeetingAction(form: FormData) { await answer(form, false); }

/* ---------- propose another time (also reschedules a confirmed meeting) ---------- */
export async function proposeTimeAction(_: O2OState, form: FormData): Promise<O2OState> {
  const user = await requireUser();
  const id = Number(form.get("id"));
  const party = await loadParty(id, user.memberId);
  if (!party) return { error: "Not allowed." };
  const { m, other } = party;
  if (!["requested", "proposed", "confirmed"].includes(m.status)) return { error: "This meeting can no longer be changed." };
  const startsAt = fromIst(String(form.get("date") ?? ""), String(form.get("time") ?? ""));
  if (!startsAt || startsAt.getTime() < Date.now()) return { error: "Pick a date and time in the future." };
  const clash = await clashInfo(user.memberId!, [m.requesterId, m.inviteeId], startsAt, m.durationMin, id);
  if (clash) return { error: "That time clashes with another one-to-one. Pick a different time.", clash };
  const note = String(form.get("note") ?? "").trim().slice(0, 300) || null;
  const ownRequest = m.status === "requested" && m.requesterId === user.memberId;
  await db.update(o).set({
    startsAt, status: ownRequest ? "requested" : "proposed", proposedById: ownRequest ? null : user.memberId,
    proposalNote: note, reminderSentAt: null, updatedAt: new Date(),
  }).where(eq(o.id, id));
  await notify(other, "o2o_proposed", `${await nameOf(user.memberId!)} suggested a new time`, `${fmtWhen(startsAt)}${note ? ` · ${note}` : ""}`, `/one-to-one/${id}`);
  await audit(user.id, "o2o_new_time", "one_to_one", id, { startsAt });
  revalidatePath("/", "layout");
  redirect(`/one-to-one/${id}`);
}

/* ---------- cancel ---------- */
export async function cancelMeetingAction(form: FormData) {
  const user = await requireUser();
  const id = Number(form.get("id"));
  const party = await loadParty(id, user.memberId);
  if (!party || !["requested", "proposed", "confirmed"].includes(party.m.status)) return;
  const reason = String(form.get("reason") ?? "").trim().slice(0, 300) || null;
  await db.update(o).set({ status: "cancelled", cancelledById: user.memberId, cancelReason: reason, updatedAt: new Date() }).where(eq(o.id, id));
  await notify(party.other, "o2o_cancelled", `${await nameOf(user.memberId!)} cancelled the one-to-one`, reason ?? fmtWhen(party.m.startsAt), `/one-to-one/${id}`);
  await audit(user.id, "o2o_cancelled", "one_to_one", id);
  revalidatePath("/", "layout");
}

/* ---------- complete ---------- */
export async function completeMeetingAction(form: FormData) {
  const user = await requireUser();
  const id = Number(form.get("id"));
  const party = await loadParty(id, user.memberId);
  if (!party || party.m.status !== "confirmed" || party.m.startsAt.getTime() > Date.now() + 30 * 60000) return;
  await db.update(o).set({ status: "completed", completedAt: new Date(), updatedAt: new Date() }).where(eq(o.id, id));
  await advanceMatch(party.m.matchId, "one_to_one_completed");
  await audit(user.id, "o2o_completed", "one_to_one", id);
  revalidatePath("/", "layout");
  redirect(`/one-to-one/${id}/outcome`);
}

/* ---------- outcome (each member records their own) ---------- */
const flag = z.string().optional().transform((v) => v === "on");
const outcomeSchema = z.object({
  understanding: flag, referralIdentified: flag, introPromised: flag, introCompleted: flag,
  opportunityIdentified: flag, followUpRequired: flag, noOpportunity: flag,
  rating: z.string().optional().transform((v) => (v ? Number(v) : null)).refine((v) => v === null || (Number.isInteger(v) && v >= 1 && v <= 5), "Rate from 1 to 5."),
  notes: opt(1500), nextAction: opt(300),
  nextFollowUp: z.string().optional().transform((v) => (v ? v : null)).refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "Pick a valid date."),
});

export async function saveOutcomeAction(_: O2OState, form: FormData): Promise<O2OState> {
  const user = await requireUser();
  const id = Number(form.get("id"));
  const party = await loadParty(id, user.memberId);
  if (!party) return { error: "Not allowed." };
  const { m } = party;
  if (m.status === "confirmed" && m.startsAt.getTime() <= Date.now() + 30 * 60000) {
    await db.update(o).set({ status: "completed", completedAt: new Date(), updatedAt: new Date() }).where(eq(o.id, id));
    await advanceMatch(m.matchId, "one_to_one_completed");
  } else if (m.status !== "completed") return { error: "You can record the outcome once the meeting has happened." };
  const p = outcomeSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return errors(p.error.issues);
  const v = p.data;
  if (v.followUpRequired && !v.nextFollowUp) return { error: "Add a follow-up date.", fieldErrors: { nextFollowUp: "Add a follow-up date." } };
  const mo = schema.meetingOutcomes;
  await db.insert(mo).values({ ...v, oneToOneId: id, memberId: user.memberId! })
    .onConflictDoUpdate({ target: [mo.oneToOneId, mo.memberId], set: { ...v, updatedAt: new Date() } });
  await audit(user.id, "o2o_outcome", "one_to_one", id, { opportunity: v.opportunityIdentified });
  revalidatePath("/", "layout");
  redirect(v.opportunityIdentified ? `/leads/new?meeting=${id}` : `/one-to-one/${id}?saved=1`);
}

/* ---------- opportunity (lead) ---------- */
const leadSchema = z.object({
  title: z.string().trim().min(5, "Give the opportunity a short title.").max(140),
  customerName: z.string().trim().min(2, "Who is the customer or company?").max(160),
  contactPerson: opt(120),
  mobile: z.string().optional().transform((v) => (v ? normaliseMobile(v) : null)).refine((v) => !v || /^\d{10}$/.test(v), "Mobile number should have 10 digits."),
  email: z.string().trim().max(160).optional().transform((v) => (v ? v : null)).refine((v) => !v || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), "Check the email address."),
  industry: opt(80), description: opt(1200), nextAction: opt(300),
  estimatedValue: z.string().optional().transform((v) => (v ? Number(v.replace(/[,\s₹]/g, "")) : null)).refine((v) => v === null || (Number.isFinite(v) && v >= 0 && v < 1e12), "Enter the value in rupees."),
  probability: z.string().optional().transform((v) => (v ? Number(v) : null)).refine((v) => v === null || (Number.isInteger(v) && v >= 0 && v <= 100), "Use 0 to 100."),
  expectedClosure: z.string().optional().transform((v) => (v ? v : null)),
  followUpDate: z.string().optional().transform((v) => (v ? v : null)),
  receiver: z.enum(["me", "other"]),
  otherId: z.string().optional().transform((v) => (v ? Number(v) : null)),
  meetingId: z.string().optional().transform((v) => (v ? Number(v) : null)),
  matchId: z.string().optional().transform((v) => (v ? Number(v) : null)),
  source: z.enum(["match", "one_to_one", "member_referral", "external_referral", "other"]).optional(),
});

export async function createLeadAction(_: O2OState, form: FormData): Promise<O2OState> {
  const user = await requireUser();
  const me = user.memberId;
  if (!me) return { error: "Your login is not linked to a member profile yet." };
  const p = leadSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return errors(p.error.issues);
  const v = p.data;
  let other = v.otherId, source = v.source ?? (v.meetingId ? "one_to_one" : v.matchId ? "match" : other ? "member_referral" : "external_referral");
  let giveId: number | null = null, askId: number | null = null, matchId: number | null = null, oneToOneId: number | null = null;
  if (v.meetingId) {
    const party = await loadParty(v.meetingId, me);
    if (!party) return { error: "Not allowed." };
    other = party.other; oneToOneId = v.meetingId; matchId = party.m.matchId; source = "one_to_one";
  } else if (v.matchId) {
    const [m] = await db.select().from(mt).where(eq(mt.id, v.matchId)).limit(1);
    if (!m || ![m.giverMemberId, m.askerMemberId].includes(me)) return { error: "Not allowed." };
    other = m.giverMemberId === me ? m.askerMemberId : m.giverMemberId; matchId = m.id; source = "match";
  }
  if (matchId) {
    const [m] = await db.select({ g: mt.giveId, a: mt.askId }).from(mt).where(eq(mt.id, matchId)).limit(1);
    giveId = m?.g ?? null; askId = m?.a ?? null;
  }
  if (other === me) other = null;
  if (v.receiver === "other" && !other) return { error: "Choose the member who receives this business." };
  const owner = v.receiver === "me" ? me : other!;
  const referrer = v.receiver === "me" ? other : me;
  const [row] = await db.insert(schema.leads).values({
    title: v.title, customerName: v.customerName, contactPerson: v.contactPerson, mobile: v.mobile, email: v.email, industry: v.industry,
    description: v.description, nextAction: v.nextAction, estimatedValue: v.estimatedValue, probability: v.probability,
    expectedClosure: v.expectedClosure, followUpDate: v.followUpDate,
    ownerMemberId: owner, referringMemberId: referrer, createdByMemberId: me, source, giveId, askId, matchId, oneToOneId,
  }).returning({ id: schema.leads.id });
  await db.insert(schema.leadActivities).values({ leadId: row.id, memberId: me, kind: "created", body: v.description });
  if (v.followUpDate) await db.insert(schema.followUps).values({ leadId: row.id, memberId: owner, dueDate: v.followUpDate, action: v.nextAction ?? "Follow up" });
  await advanceMatch(matchId, "opportunity_created");
  if (other) await notify(other, "lead_created", `${await nameOf(me)} created an opportunity with you`, `${v.title} · ${v.customerName}`, `/leads/${row.id}`);
  await audit(user.id, "lead_created", "lead", row.id, { source, oneToOneId, matchId });
  revalidatePath("/", "layout");
  redirect(`/leads/${row.id}`);
}
