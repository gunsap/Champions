"use server";
import { revalidatePath } from "next/cache";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { requireUser, requireRole } from "@/lib/auth";
import { notify } from "@/lib/notify";
import { audit } from "@/lib/audit";
import { setThresholds } from "@/lib/settings";
import { recomputeAll } from "@/lib/matching";

const mt = schema.matches, cr = schema.connectionRequests;
const EARLY = ["new", "viewed", "interested"] as const;

/* ---------- match status ---------- */
const STATUS_BY_ACTION = { interested: "interested", connected: "accepted", not_relevant: "not_relevant", reopen: "viewed", close: "closed" } as const;

export async function setMatchStatusAction(form: FormData) {
  const user = await requireUser();
  const id = Number(form.get("id"));
  const act = String(form.get("act")) as keyof typeof STATUS_BY_ACTION;
  const status = STATUS_BY_ACTION[act];
  if (!status) return;
  const [m] = await db.select().from(mt).where(eq(mt.id, id)).limit(1);
  if (!m) return;
  const party = user.memberId === m.giverMemberId || user.memberId === m.askerMemberId;
  if (!party && user.role !== "admin") return;
  await db.update(mt).set({ status, updatedAt: new Date() }).where(eq(mt.id, id));
  await audit(user.id, "match_status", "match", id, { status });
  if (act === "interested" && party) {
    const other = user.memberId === m.giverMemberId ? m.askerMemberId : m.giverMemberId;
    const [me] = await db.select({ name: schema.members.fullName }).from(schema.members).where(eq(schema.members.id, user.memberId!)).limit(1);
    await notify(other, "match_interest", `${me?.name ?? "A member"} is interested in your match`, null, `/matches/${id}`);
  }
  revalidatePath("/", "layout");
}

/* ---------- connection requests: "I can help" on an Ask, "Request introduction" on a Give ---------- */
export type RequestState = { error?: string; ok?: string } | undefined;

const reqSchema = z.object({
  kind: z.enum(["can_help", "intro_request"]),
  targetId: z.coerce.number().int().positive(),
  message: z.string().trim().max(500, "Keep the message under 500 characters.").optional().transform((v) => (v ? v : null)),
});

export async function sendRequestAction(_: RequestState, form: FormData): Promise<RequestState> {
  const user = await requireUser();
  if (!user.memberId) return { error: "Your login is not linked to a member profile yet." };
  const p = reqSchema.safeParse({ kind: form.get("kind"), targetId: form.get("targetId"), message: form.get("message") ?? undefined });
  if (!p.success) return { error: p.error.issues[0].message };
  const { kind, targetId, message } = p.data;
  const me = user.memberId;

  const item = kind === "can_help"
    ? (await db.select({ id: schema.asks.id, memberId: schema.asks.memberId, title: schema.asks.title, active: schema.asks.active }).from(schema.asks).where(eq(schema.asks.id, targetId)).limit(1))[0]
    : (await db.select({ id: schema.gives.id, memberId: schema.gives.memberId, title: schema.gives.title, active: schema.gives.active }).from(schema.gives).where(eq(schema.gives.id, targetId)).limit(1))[0];
  if (!item || !item.active) return { error: "This item is no longer active." };
  if (item.memberId === me) return { error: "This is your own item." };

  const dup = await db.select({ id: cr.id }).from(cr).where(and(eq(cr.fromMemberId, me), eq(cr.status, "pending"),
    kind === "can_help" ? eq(cr.askId, targetId) : eq(cr.giveId, targetId))).limit(1);
  if (dup[0]) return { ok: "Already sent. You'll be notified when they reply." };

  // Link to the best current match between my items and this one, if there is one.
  const [match] = await db.select({ id: mt.id, giveId: mt.giveId, askId: mt.askId, status: mt.status }).from(mt)
    .where(and(eq(mt.current, true), kind === "can_help" ? and(eq(mt.askId, targetId), eq(mt.giverMemberId, me)) : and(eq(mt.giveId, targetId), eq(mt.askerMemberId, me))))
    .orderBy(desc(mt.score)).limit(1);

  const [row] = await db.insert(cr).values({
    fromMemberId: me, toMemberId: item.memberId, kind, message,
    askId: kind === "can_help" ? targetId : match?.askId ?? null,
    giveId: kind === "intro_request" ? targetId : match?.giveId ?? null,
    matchId: match?.id ?? null,
  }).returning({ id: cr.id });
  if (match && (EARLY as readonly string[]).includes(match.status)) {
    await db.update(mt).set({ status: "connection_requested", updatedAt: new Date() }).where(eq(mt.id, match.id));
  }
  const [from] = await db.select({ name: schema.members.fullName }).from(schema.members).where(eq(schema.members.id, me)).limit(1);
  await notify(item.memberId, kind === "can_help" ? "request_can_help" : "request_intro",
    kind === "can_help" ? `${from.name} can help with your Ask` : `${from.name} asked about your Give`,
    `“${item.title}”${message ? ` · ${message}` : ""}`, `/matches/requests#r${row.id}`);
  await audit(user.id, "request_sent", "connection_request", row.id, { kind, targetId });
  revalidatePath("/", "layout");
  return { ok: kind === "can_help" ? "Sent. They'll see that you can help." : "Request sent. They'll be notified." };
}

export async function acceptRequestAction(form: FormData) { await respond(form, "accepted"); }
export async function declineRequestAction(form: FormData) { await respond(form, "declined"); }

async function respond(form: FormData, decision: "accepted" | "declined") {
  const user = await requireUser();
  const id = Number(form.get("id"));
  const reply = String(form.get("reply") ?? "").trim().slice(0, 500) || null;
  const [r] = await db.select().from(cr).where(eq(cr.id, id)).limit(1);
  if (!r || r.toMemberId !== user.memberId || r.status !== "pending") return;
  await db.update(cr).set({ status: decision, reply, respondedAt: new Date() }).where(eq(cr.id, id));
  if (r.matchId && decision === "accepted") {
    await db.update(mt).set({ status: "accepted", updatedAt: new Date() })
      .where(and(eq(mt.id, r.matchId), inArray(mt.status, ["new", "viewed", "interested", "connection_requested"])));
  }
  const [me] = await db.select({ name: schema.members.fullName }).from(schema.members).where(eq(schema.members.id, r.toMemberId)).limit(1);
  await notify(r.fromMemberId, decision === "accepted" ? "request_accepted" : "request_declined",
    decision === "accepted" ? `${me.name} accepted your connection` : `${me.name} declined for now`,
    reply, `/matches/requests#r${id}`);
  await audit(user.id, `request_${decision}`, "connection_request", id);
  revalidatePath("/", "layout");
}

export async function withdrawRequestAction(form: FormData) {
  const user = await requireUser();
  const id = Number(form.get("id"));
  await db.update(cr).set({ status: "withdrawn", respondedAt: new Date() })
    .where(and(eq(cr.id, id), eq(cr.fromMemberId, user.memberId ?? -1), eq(cr.status, "pending")));
  revalidatePath("/", "layout");
}

/* ---------- notifications ---------- */
export async function markAllReadAction() {
  const user = await requireUser();
  if (!user.memberId) return;
  const n = schema.notifications;
  await db.update(n).set({ readAt: new Date() }).where(and(eq(n.memberId, user.memberId), isNull(n.readAt)));
  revalidatePath("/", "layout");
}

/* ---------- admin: thresholds and recompute ---------- */
export type ThresholdState = { error?: string; ok?: string } | undefined;
export async function saveThresholdsAction(_: ThresholdState, form: FormData): Promise<ThresholdState> {
  const user = await requireRole("admin");
  const n = (k: string) => Number(form.get(k));
  const t = { excellent: n("excellent"), strong: n("strong"), potential: n("potential") };
  if (![t.excellent, t.strong, t.potential].every((x) => Number.isInteger(x) && x >= 1 && x <= 100)) return { error: "Use whole numbers from 1 to 100." };
  if (!(t.excellent > t.strong && t.strong > t.potential)) return { error: "Excellent must be above Strong, and Strong above Potential." };
  await setThresholds(t);
  const created = await recomputeAll(true);
  await audit(user.id, "match_thresholds", "settings", "match_thresholds", t);
  revalidatePath("/", "layout");
  return { ok: `Saved. Matches recalculated${created ? `, ${created} new` : ""}.` };
}

export async function recomputeAction(_: ThresholdState): Promise<ThresholdState> {
  const user = await requireRole("admin");
  const created = await recomputeAll(true);
  const [{ n }] = await db.select({ n: sql<number>`count(*) filter (where ${mt.current})::int` }).from(mt);
  await audit(user.id, "match_recompute", "settings", undefined, { created });
  revalidatePath("/", "layout");
  return { ok: `Done. ${n} current matches, ${created} new.` };
}
