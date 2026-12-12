"use server";
import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { requireUser, canManageDues } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notify";
import { getDueSettings, setDueSettings, quarterByKey, fmtDate, PAYMENT_MODES } from "@/lib/dues";
import { inr, istDay } from "@/lib/time";

export type DuesState = { ok?: string; error?: string } | undefined;

async function treasurer() {
  const u = await requireUser();
  return canManageDues(u) ? u : null;
}
const NO = { error: "Only the treasurer and the admin can change dues." };
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.");
const rupees = z.coerce.number({ error: "Enter an amount in rupees." }).int("Use whole rupees.").min(1, "Enter an amount in rupees.").max(10_000_000, "That amount looks too large.");
const done = () => { revalidatePath("/dues", "layout"); revalidatePath("/business"); };

async function activeMemberIds() {
  return (await db.select({ id: schema.members.id }).from(schema.members).where(eq(schema.members.status, "active"))).map((m) => m.id);
}

/** Raises the quarterly meeting fee for every active member who doesn't have it for that quarter yet. */
export async function raiseQuarterFeeAction(_: DuesState, form: FormData): Promise<DuesState> {
  const u = await treasurer(); if (!u) return NO;
  const p = z.object({ quarter: z.string(), amount: rupees, dueDate: ymd, notify: z.string().optional() }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0].message };
  const q = quarterByKey(p.data.quarter);
  if (!q) return { error: "Pick a quarter." };
  const ids = await activeMemberIds();
  if (!ids.length) return { error: "There are no active members." };
  const created = await db.insert(schema.dues).values(ids.map((memberId) => ({
    memberId, kind: "meeting_fee" as const, period: q.key, label: q.label, amount: p.data.amount, dueDate: p.data.dueDate, createdByUserId: u.id,
  }))).onConflictDoNothing().returning({ id: schema.dues.id, memberId: schema.dues.memberId });
  const s = await getDueSettings();
  if (s.meetingFee !== p.data.amount) await setDueSettings({ ...s, meetingFee: p.data.amount });
  if (p.data.notify === "on") for (const c of created) await notify(c.memberId, "due", `Meeting fee for ${q.label}: ${inr(p.data.amount)}`, `Please pay by ${fmtDate(p.data.dueDate)}.`, "/dues/mine");
  await audit(u.id, "dues_raised", "dues", q.key, { amount: p.data.amount, created: created.length });
  done();
  const skipped = ids.length - created.length;
  return { ok: `${q.label} fee of ${inr(p.data.amount)} raised for ${created.length} member${created.length === 1 ? "" : "s"}${skipped ? ` (${skipped} already had it)` : ""}.` };
}

/** Adds a membership renewal due for one member, or for every active member. */
export async function addRenewalAction(_: DuesState, form: FormData): Promise<DuesState> {
  const u = await treasurer(); if (!u) return NO;
  const p = z.object({ memberId: z.string().min(1, "Pick a member."), amount: rupees, dueDate: ymd, notes: z.string().trim().max(300).optional(), notify: z.string().optional() })
    .safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0].message };
  const ids = p.data.memberId === "all" ? await activeMemberIds() : [Number(p.data.memberId)].filter(Number.isInteger);
  if (!ids.length) return { error: "Pick a member." };
  const created = await db.insert(schema.dues).values(ids.map((memberId) => ({
    memberId, kind: "renewal" as const, period: p.data.dueDate, label: "Membership renewal", amount: p.data.amount, dueDate: p.data.dueDate,
    notes: p.data.notes || null, createdByUserId: u.id,
  }))).onConflictDoNothing().returning({ id: schema.dues.id, memberId: schema.dues.memberId });
  if (!created.length) return { error: "That renewal is already recorded for this due date." };
  const s = await getDueSettings();
  if (s.renewalFee !== p.data.amount) await setDueSettings({ ...s, renewalFee: p.data.amount });
  if (p.data.notify === "on") for (const c of created) await notify(c.memberId, "due", `Membership renewal: ${inr(p.data.amount)}`, `Due by ${fmtDate(p.data.dueDate)}.`, "/dues/mine");
  await audit(u.id, "renewal_added", "dues", undefined, { amount: p.data.amount, dueDate: p.data.dueDate, created: created.length });
  done();
  return { ok: `Renewal of ${inr(p.data.amount)} due ${fmtDate(p.data.dueDate)} added for ${created.length} member${created.length === 1 ? "" : "s"}.` };
}

/** Records a full or part payment against one due. */
export async function recordPaymentAction(_: DuesState, form: FormData): Promise<DuesState> {
  const u = await treasurer(); if (!u) return NO;
  const p = z.object({ id: z.coerce.number().int(), amount: rupees, paidOn: ymd, mode: z.enum(PAYMENT_MODES, { error: "Pick how it was paid." }), reference: z.string().trim().max(120).optional() })
    .safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0].message };
  if (p.data.paidOn > istDay(new Date())) return { error: "The payment date can't be in the future." };
  const [d] = await db.select().from(schema.dues).where(eq(schema.dues.id, p.data.id)).limit(1);
  if (!d) return { error: "That due no longer exists." };
  const balance = d.amount - d.paidAmount;
  if (balance <= 0) return { error: "This is already fully paid." };
  if (p.data.amount > balance) return { error: `Only ${inr(balance)} is pending on this due.` };
  const reference = [d.reference, p.data.reference].filter(Boolean).join("; ") || null;
  await db.update(schema.dues).set({ paidAmount: d.paidAmount + p.data.amount, paidOn: p.data.paidOn, paymentMode: p.data.mode, reference, updatedAt: new Date() })
    .where(eq(schema.dues.id, d.id));
  await audit(u.id, "due_payment", "dues", d.id, { amount: p.data.amount, mode: p.data.mode });
  done();
  return { ok: p.data.amount === balance ? "Marked as paid." : `${inr(p.data.amount)} recorded. ${inr(balance - p.data.amount)} still pending.` };
}

/** Clears a payment recorded by mistake. */
export async function undoPaymentAction(form: FormData) {
  const u = await treasurer(); if (!u) return;
  const id = Number(form.get("id"));
  if (!Number.isInteger(id)) return;
  await db.update(schema.dues).set({ paidAmount: 0, paidOn: null, paymentMode: null, reference: null, updatedAt: new Date() }).where(eq(schema.dues.id, id));
  await audit(u.id, "due_payment_undone", "dues", id);
  done();
}

/** Removes (waives) a due that has no payment against it. */
export async function removeDueAction(form: FormData) {
  const u = await treasurer(); if (!u) return;
  const ids = String(form.get("id") ?? "").split(",").map(Number).filter(Number.isInteger);
  if (!ids.length) return;
  await db.delete(schema.dues).where(and(inArray(schema.dues.id, ids), eq(schema.dues.paidAmount, 0)));
  await audit(u.id, "due_removed", "dues", ids.join(","));
  done();
}

export async function saveDueSettingsAction(_: DuesState, form: FormData): Promise<DuesState> {
  const u = await treasurer(); if (!u) return NO;
  const p = z.object({ meetingFee: rupees }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0].message };
  const s = await getDueSettings();
  await setDueSettings({ ...s, meetingFee: p.data.meetingFee });
  await audit(u.id, "dues_settings", "settings", "dues", { meetingFee: p.data.meetingFee });
  done();
  return { ok: `Quarterly meeting fee set to ${inr(p.data.meetingFee)}.` };
}
