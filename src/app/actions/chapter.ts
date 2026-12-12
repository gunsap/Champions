"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, isNotNull, ne } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { requireUser, isLeadership, normaliseMobile } from "@/lib/auth";
import { notify } from "@/lib/notify";
import { audit } from "@/lib/audit";
import { canSeeLead } from "@/lib/leads";
import { istDay } from "@/lib/time";

export type ChapterState = { error?: string; ok?: string; fieldErrors?: Record<string, string> } | undefined;
const opt = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters.`).optional().transform((v) => (v ? v : null));
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.");
function errors(issues: z.core.$ZodIssue[]) {
  const fieldErrors: Record<string, string> = {};
  for (const i of issues) fieldErrors[String(i.path[0])] ??= i.message;
  return { error: "Please check the highlighted fields.", fieldErrors };
}
async function leadership() {
  const user = await requireUser();
  return isLeadership(user) ? user : null;
}

/* ---------- weekly meetings ---------- */
const meetingSchema = z.object({ meetingDate: ymd, theme: opt(160), agenda: opt(3000), notes: opt(3000) });

export async function saveMeetingAction(_: ChapterState, form: FormData): Promise<ChapterState> {
  const user = await leadership();
  if (!user) return { error: "Only the head table and admin can plan chapter meetings." };
  const p = meetingSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return errors(p.error.issues);
  const id = form.get("id") ? Number(form.get("id")) : null;
  const wm = schema.weeklyMeetings;
  const clash = await db.select({ id: wm.id }).from(wm).where(and(eq(wm.meetingDate, p.data.meetingDate), id ? ne(wm.id, id) : undefined)).limit(1);
  if (clash[0]) return { error: "There is already a meeting on that date.", fieldErrors: { meetingDate: "Already planned." } };
  let savedId = id;
  if (id) await db.update(wm).set({ ...p.data, updatedAt: new Date() }).where(eq(wm.id, id));
  else savedId = (await db.insert(wm).values({ ...p.data, createdByUserId: user.id }).returning({ id: wm.id }))[0].id;
  await audit(user.id, id ? "meeting_updated" : "meeting_created", "weekly_meeting", savedId!);
  revalidatePath("/", "layout");
  redirect(`/meetings/${savedId}`);
}

export async function saveAttendanceAction(_: ChapterState, form: FormData): Promise<ChapterState> {
  const user = await leadership();
  if (!user) return { error: "Only the head table and admin can take attendance." };
  const meetingId = Number(form.get("meetingId"));
  const ok = new Set(["present", "late", "substitute", "absent", "medical"]);
  const a = schema.attendance;
  let n = 0;
  for (const [k, v] of form.entries()) {
    const m = /^att_(\d+)$/.exec(k);
    if (!m || typeof v !== "string") continue;
    const memberId = Number(m[1]);
    if (!v) { await db.delete(a).where(and(eq(a.meetingId, meetingId), eq(a.memberId, memberId))); continue; }
    if (!ok.has(v)) continue;
    const status = v as "present" | "late" | "substitute" | "absent" | "medical";
    await db.insert(a).values({ meetingId, memberId, status }).onConflictDoUpdate({ target: [a.meetingId, a.memberId], set: { status, updatedAt: new Date() } });
    n++;
  }
  await audit(user.id, "attendance_saved", "weekly_meeting", meetingId, { marked: n });
  revalidatePath("/", "layout");
  return { ok: `Attendance saved for ${n} members.` };
}

const visitorSchema = z.object({
  name: z.string().trim().min(2, "Visitor's name?").max(120), business: opt(160), notes: opt(400),
  mobile: z.string().optional().transform((v) => (v ? normaliseMobile(v) : null)).refine((v) => !v || /^\d{10}$/.test(v), "Mobile number should have 10 digits."),
  invitedBy: z.string().optional().transform((v) => (v ? Number(v) : null)),
});
export async function addVisitorAction(_: ChapterState, form: FormData): Promise<ChapterState> {
  const user = await requireUser();
  const meetingId = Number(form.get("meetingId"));
  const p = visitorSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return errors(p.error.issues);
  // Members record their own visitors; the head table can record anyone's.
  const invitedBy = isLeadership(user) ? p.data.invitedBy ?? user.memberId : user.memberId;
  if (!invitedBy && !isLeadership(user)) return { error: "Your login is not linked to a member profile." };
  await db.insert(schema.visitors).values({ meetingId, name: p.data.name, business: p.data.business, mobile: p.data.mobile, notes: p.data.notes, invitedByMemberId: invitedBy });
  revalidatePath("/", "layout");
  return { ok: `${p.data.name} added.` };
}
export async function removeVisitorAction(form: FormData) {
  const user = await requireUser();
  const id = Number(form.get("id"));
  const v = schema.visitors;
  const [row] = await db.select().from(v).where(eq(v.id, id)).limit(1);
  if (!row || (!isLeadership(user) && row.invitedByMemberId !== user.memberId)) return;
  await db.delete(v).where(eq(v.id, id));
  revalidatePath("/", "layout");
}

/* ---------- announcements ---------- */
const annSchema = z.object({
  title: z.string().trim().min(4, "Add a short title.").max(140), body: opt(2000),
  pinned: z.string().optional().transform((v) => v === "on"),
  expiresOn: z.string().optional().transform((v) => (v ? v : null)),
  notifyAll: z.string().optional().transform((v) => v === "on"),
});
export async function announceAction(_: ChapterState, form: FormData): Promise<ChapterState> {
  const user = await leadership();
  if (!user) return { error: "Only the head table and admin can post announcements." };
  const p = annSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return errors(p.error.issues);
  const { notifyAll, ...values } = p.data;
  const [row] = await db.insert(schema.announcements).values({ ...values, createdByUserId: user.id }).returning({ id: schema.announcements.id });
  let sent = 0;
  if (notifyAll) {
    const m = schema.members;
    const everyone = await db.select({ id: m.id }).from(m).where(and(eq(m.status, "active"), isNotNull(m.userId)));
    // One insert for everybody, instead of one round trip per member.
    if (everyone.length) {
      await db.insert(schema.notifications).values(everyone.map((x) => ({
        memberId: x.id, kind: "announcement", title: values.title, body: values.body?.slice(0, 160) ?? null, link: "/announcements",
      })));
    }
    sent = everyone.length;
  }
  await audit(user.id, "announcement_posted", "announcement", row.id, { notified: sent });
  revalidatePath("/", "layout");
  return { ok: notifyAll ? `Posted and sent to ${sent} members.` : "Posted." };
}
export async function deleteAnnouncementAction(form: FormData) {
  const user = await leadership();
  if (!user) return;
  await db.delete(schema.announcements).where(eq(schema.announcements.id, Number(form.get("id"))));
  revalidatePath("/", "layout");
}

/* ---------- success stories ---------- */
const storySchema = z.object({
  title: z.string().trim().min(5, "Give the story a short headline.").max(140),
  referringMemberId: z.coerce.number().int().positive("Who gave the referral?"),
  receivingMemberId: z.coerce.number().int().positive("Who received the business?"),
  customer: z.string().trim().min(2, "Who was the customer?").max(160),
  businessValue: z.string().optional().transform((v) => (v ? Number(v.replace(/[,\s₹]/g, "")) : null)).refine((v) => v === null || (Number.isFinite(v) && v >= 0 && v < 1e12), "Enter the value in rupees."),
  storyDate: ymd, description: opt(2000),
  leadId: z.string().optional().transform((v) => (v ? Number(v) : null)),
});
export async function saveStoryAction(_: ChapterState, form: FormData): Promise<ChapterState> {
  const user = await requireUser();
  const p = storySchema.safeParse(Object.fromEntries(form));
  if (!p.success) return errors(p.error.issues);
  const v = p.data;
  if (v.referringMemberId === v.receivingMemberId) return { error: "The referrer and receiver should be two different members." };
  if (!isLeadership(user) && ![v.referringMemberId, v.receivingMemberId].includes(user.memberId ?? -1)) return { error: "You can record stories you were part of. The head table can record any." };
  if (v.storyDate > istDay(new Date())) return { error: "The date can't be in the future.", fieldErrors: { storyDate: "Can't be in the future." } };
  if (v.leadId) {
    const [lead] = await db.select().from(schema.leads).where(eq(schema.leads.id, v.leadId)).limit(1);
    if (!lead || !canSeeLead(user, lead)) return { error: "Not allowed." };
    const dup = await db.select({ id: schema.successStories.id }).from(schema.successStories).where(eq(schema.successStories.leadId, v.leadId)).limit(1);
    if (dup[0]) redirect(`/stories#s${dup[0].id}`);
  }
  const [row] = await db.insert(schema.successStories).values({ ...v, createdByMemberId: user.memberId }).returning({ id: schema.successStories.id });
  for (const other of [v.referringMemberId, v.receivingMemberId].filter((x) => x !== user.memberId)) {
    await notify(other, "story", "You're in a new success story", v.title, `/stories#s${row.id}`);
  }
  await audit(user.id, "story_created", "success_story", row.id);
  revalidatePath("/", "layout");
  redirect(`/stories#s${row.id}`);
}
export async function deleteStoryAction(form: FormData) {
  const user = await requireUser();
  const id = Number(form.get("id"));
  const s = schema.successStories;
  const [row] = await db.select().from(s).where(eq(s.id, id)).limit(1);
  if (!row || (!isLeadership(user) && row.createdByMemberId !== user.memberId)) return;
  await db.delete(s).where(eq(s.id, id));
  revalidatePath("/", "layout");
}
