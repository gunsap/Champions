"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, asc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { requireUser, normaliseMobile, type CurrentUser } from "@/lib/auth";
import { notify } from "@/lib/notify";
import { audit } from "@/lib/audit";
import { canEditLead, stageIndex, STAGE_LABEL, OPEN_STAGES, STAGES } from "@/lib/leads";
import { istDay } from "@/lib/time";

export type LeadState = { error?: string; ok?: string; fieldErrors?: Record<string, string> } | undefined;
const l = schema.leads, f = schema.followUps, a = schema.leadActivities;
const opt = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters.`).optional().transform((v) => (v ? v : null));
const dateOpt = z.string().optional().transform((v) => (v ? v : null)).refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "Pick a valid date.");
const money = z.string().optional().transform((v) => (v ? Number(v.replace(/[,\s₹]/g, "")) : null)).refine((v) => v === null || (Number.isFinite(v) && v >= 0 && v < 1e12), "Enter the value in rupees.");

function errors(issues: z.core.$ZodIssue[]) {
  const fieldErrors: Record<string, string> = {};
  for (const i of issues) fieldErrors[String(i.path[0])] ??= i.message;
  return { error: "Please check the highlighted fields.", fieldErrors };
}
async function load(user: CurrentUser, id: number) {
  const [lead] = await db.select().from(l).where(eq(l.id, id)).limit(1);
  return lead && canEditLead(user, lead) ? lead : null;
}
async function nameOf(id: number | null) {
  if (!id) return "The admin";
  return (await db.select({ n: schema.members.fullName }).from(schema.members).where(eq(schema.members.id, id)).limit(1))[0]?.n ?? "A member";
}
/** Tells the other member(s) on the lead, never the person who acted. */
async function tellOthers(lead: typeof l.$inferSelect, actor: number | null, title: string, body: string | null) {
  const who = new Set([lead.ownerMemberId, lead.referringMemberId, lead.createdByMemberId].filter((x): x is number => !!x && x !== actor));
  for (const m of who) await notify(m, "lead_update", title, body, `/leads/${lead.id}`);
}
/** Keeps the lead's next action and follow-up date in step with its earliest open follow-up. */
async function syncNext(leadId: number) {
  const [next] = await db.select({ due: f.dueDate, action: f.action }).from(f).where(and(eq(f.leadId, leadId), isNull(f.doneAt))).orderBy(asc(f.dueDate)).limit(1);
  await db.update(l).set({ followUpDate: next?.due ?? null, nextAction: next?.action ?? null, updatedAt: new Date() }).where(eq(l.id, leadId));
}
function done(leadId: number) {
  revalidatePath("/", "layout");
  return leadId;
}

/* ---------- move along the pipeline (open stages; Won/Lost go through closeLeadAction) ---------- */
export async function moveStageAction(form: FormData) {
  const user = await requireUser();
  const lead = await load(user, Number(form.get("id")));
  const to = String(form.get("stage"));
  if (!lead || !(OPEN_STAGES as readonly string[]).includes(to) || to === lead.stage) return;
  const reopening = lead.stage === "won" || lead.stage === "lost";
  await db.update(l).set({
    stage: to as (typeof OPEN_STAGES)[number], furthestStage: Math.max(lead.furthestStage, stageIndex(to)), updatedAt: new Date(),
    ...(reopening ? { closedAt: null, closeReason: null, actualValue: null } : {}),
  }).where(eq(l.id, lead.id));
  await db.insert(a).values({ leadId: lead.id, memberId: user.memberId, kind: "stage", fromStage: lead.stage, toStage: to as (typeof STAGES)[number], body: reopening ? "Reopened" : null });
  await tellOthers(lead, user.memberId, `${await nameOf(user.memberId)} moved “${lead.title}” to ${STAGE_LABEL[to]}`, lead.customerName);
  await audit(user.id, "lead_stage", "lead", lead.id, { from: lead.stage, to });
  done(lead.id);
}

/* ---------- Won / Lost ---------- */
const closeSchema = z.object({
  outcome: z.enum(["won", "lost"]),
  closedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick the closure date."),
  actualValue: money,
  closeReason: z.string().trim().min(3, "Say briefly why it was won or lost.").max(400),
  remarks: opt(800),
});
export async function closeLeadAction(_: LeadState, form: FormData): Promise<LeadState> {
  const user = await requireUser();
  const lead = await load(user, Number(form.get("id")));
  if (!lead) return { error: "Not allowed." };
  const p = closeSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return errors(p.error.issues);
  const v = p.data;
  if (v.outcome === "won" && v.actualValue == null) return { error: "Enter the business value won.", fieldErrors: { actualValue: "Enter the value won." } };
  if (v.closedAt > istDay(new Date())) return { error: "The closure date can't be in the future.", fieldErrors: { closedAt: "Can't be in the future." } };
  await db.update(l).set({
    stage: v.outcome, closedAt: v.closedAt, actualValue: v.outcome === "won" ? v.actualValue : null, closeReason: v.closeReason,
    remarks: v.remarks ?? lead.remarks, furthestStage: v.outcome === "won" ? 5 : lead.furthestStage, updatedAt: new Date(),
  }).where(eq(l.id, lead.id));
  await db.update(f).set({ doneAt: new Date(), doneNote: `Lead ${v.outcome}` }).where(and(eq(f.leadId, lead.id), isNull(f.doneAt)));
  await syncNext(lead.id);
  await db.insert(a).values({ leadId: lead.id, memberId: user.memberId, kind: "stage", fromStage: lead.stage, toStage: v.outcome,
    body: [v.closeReason, v.outcome === "won" && v.actualValue != null ? `Value ₹${v.actualValue.toLocaleString("en-IN")}` : null, v.remarks].filter(Boolean).join(" · ") });
  await tellOthers(lead, user.memberId, v.outcome === "won" ? `Won: “${lead.title}”` : `Closed as lost: “${lead.title}”`, `${lead.customerName} · ${v.closeReason}`);
  await audit(user.id, `lead_${v.outcome}`, "lead", lead.id, { actualValue: v.actualValue });
  done(lead.id);
  return { ok: v.outcome === "won" ? "Marked as won. Well done!" : "Marked as lost. It stays in your history." };
}

/* ---------- activity log (note, call, meeting, email, WhatsApp) with an optional follow-up ---------- */
const activitySchema = z.object({
  kind: z.enum(["note", "call", "meeting", "email", "whatsapp"]),
  body: z.string().trim().min(2, "Write what happened.").max(1500),
  followUpDate: dateOpt, followUpAction: opt(200),
});
export async function addActivityAction(_: LeadState, form: FormData): Promise<LeadState> {
  const user = await requireUser();
  const lead = await load(user, Number(form.get("id")));
  if (!lead) return { error: "Not allowed." };
  const p = activitySchema.safeParse(Object.fromEntries(form));
  if (!p.success) return errors(p.error.issues);
  const v = p.data;
  await db.insert(a).values({ leadId: lead.id, memberId: user.memberId, kind: v.kind, body: v.body });
  if (v.followUpDate && user.memberId) {
    await db.insert(f).values({ leadId: lead.id, memberId: user.memberId, dueDate: v.followUpDate, action: v.followUpAction ?? "Follow up" });
    await syncNext(lead.id);
  } else {
    await db.update(l).set({ updatedAt: new Date() }).where(eq(l.id, lead.id));
  }
  await audit(user.id, "lead_activity", "lead", lead.id, { kind: v.kind });
  done(lead.id);
  return { ok: "Added." };
}

/* ---------- follow-ups ---------- */
const fuSchema = z.object({
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date."),
  action: z.string().trim().min(2, "What needs doing?").max(200),
});
export async function addFollowUpAction(_: LeadState, form: FormData): Promise<LeadState> {
  const user = await requireUser();
  const lead = await load(user, Number(form.get("id")));
  if (!lead || !user.memberId) return { error: "Not allowed." };
  if (lead.stage === "won" || lead.stage === "lost") return { error: "This lead is closed. Reopen it to plan follow-ups." };
  const p = fuSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return errors(p.error.issues);
  await db.insert(f).values({ leadId: lead.id, memberId: user.memberId, dueDate: p.data.dueDate, action: p.data.action });
  await syncNext(lead.id);
  done(lead.id);
  return { ok: "Follow-up added." };
}

export async function completeFollowUpAction(form: FormData) {
  const user = await requireUser();
  const id = Number(form.get("id"));
  const note = String(form.get("note") ?? "").trim().slice(0, 300) || null;
  const [fu] = await db.select().from(f).where(eq(f.id, id)).limit(1);
  if (!fu || fu.doneAt) return;
  const lead = await load(user, fu.leadId);
  if (!lead) return;
  await db.update(f).set({ doneAt: new Date(), doneNote: note }).where(eq(f.id, id));
  await db.insert(a).values({ leadId: fu.leadId, memberId: user.memberId, kind: "follow_up_done", body: note ? `${fu.action} · ${note}` : fu.action });
  await syncNext(fu.leadId);
  done(fu.leadId);
}

export async function completeMeetingFollowUpAction(form: FormData) {
  const user = await requireUser();
  const id = Number(form.get("id"));
  const mo = schema.meetingOutcomes;
  await db.update(mo).set({ followUpDoneAt: new Date() }).where(and(eq(mo.id, id), eq(mo.memberId, user.memberId ?? -1)));
  revalidatePath("/", "layout");
}

/* ---------- edit details ---------- */
const editSchema = z.object({
  title: z.string().trim().min(5, "Give the opportunity a short title.").max(140),
  customerName: z.string().trim().min(2, "Who is the customer or company?").max(160),
  contactPerson: opt(120),
  mobile: z.string().optional().transform((v) => (v ? normaliseMobile(v) : null)).refine((v) => !v || /^\d{10}$/.test(v), "Mobile number should have 10 digits."),
  email: z.string().trim().max(160).optional().transform((v) => (v ? v : null)).refine((v) => !v || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), "Check the email address."),
  industry: opt(80), category: opt(120), description: opt(1200), remarks: opt(800),
  estimatedValue: money,
  probability: z.string().optional().transform((v) => (v ? Number(v) : null)).refine((v) => v === null || (Number.isInteger(v) && v >= 0 && v <= 100), "Use 0 to 100."),
  expectedClosure: dateOpt,
});
export async function updateLeadAction(_: LeadState, form: FormData): Promise<LeadState> {
  const user = await requireUser();
  const lead = await load(user, Number(form.get("id")));
  if (!lead) return { error: "Not allowed." };
  const p = editSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return errors(p.error.issues);
  const changed = (Object.keys(p.data) as (keyof typeof p.data)[]).filter((k) => String(p.data[k] ?? "") !== String(lead[k] ?? ""));
  await db.update(l).set({ ...p.data, updatedAt: new Date() }).where(eq(l.id, lead.id));
  if (changed.length) await db.insert(a).values({ leadId: lead.id, memberId: user.memberId, kind: "edited", body: `Updated ${changed.map((k) => k.replace(/([A-Z])/g, " $1").toLowerCase()).join(", ")}` });
  await audit(user.id, "lead_edited", "lead", lead.id, { fields: changed });
  done(lead.id);
  redirect(`/leads/${lead.id}`);
}

