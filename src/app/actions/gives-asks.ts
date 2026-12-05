"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { requireUser, type CurrentUser } from "@/lib/auth";
import { MAX_ACTIVE } from "@/lib/gives-asks";
import { refreshForAsk, refreshForGive } from "@/lib/matching";
import { audit } from "@/lib/audit";

export type FormState = { error?: string; fieldErrors?: Record<string, string> } | undefined;
type Kind = "give" | "ask";

const opt = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters.`).optional().transform((v) => (v ? v : null));
const common = {
  title: z.string().trim().min(8, "Write a short title of at least 8 characters.").max(120, "Keep the title under 120 characters."),
  description: opt(800), industry: opt(80), category: opt(120), targetDesignation: opt(120), geography: opt(120),
  keywords: z.string().trim().max(300).optional().transform((v) => {
    if (!v) return null;
    const parts = [...new Set(v.split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean))].slice(0, 12);
    return parts.length ? parts.join(", ") : null;
  }),
};
const giveSchema = z.object({ ...common, targetCompanyType: opt(120), assistanceType: opt(60), availability: opt(160) });
const askSchema = z.object({
  ...common, targetCompany: opt(160), expectedIntro: opt(300),
  priority: z.enum(["high", "medium", "low"]).default("medium"),
  requiredBy: z.string().optional().transform((v) => (v ? v : null)).refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "Pick a valid date."),
});

function table(kind: Kind) { return kind === "give" ? schema.gives : schema.asks; }
const label = (kind: Kind) => (kind === "give" ? "Give" : "Ask");
const listPath = (kind: Kind) => (kind === "give" ? "/business/gives" : "/business/asks");

/** Members manage their own; the chapter admin can manage anyone's. */
function canManage(user: CurrentUser, memberId: number) {
  return user.role === "admin" || user.memberId === memberId;
}

/** Locks the member row, then checks the active count, so two quick saves cannot both take the fifth slot. */
async function withSlot<T>(kind: Kind, memberId: number, excludeId: number | null, fn: (tx: typeof db) => Promise<T>): Promise<T | "full"> {
  const t = table(kind);
  return db.transaction(async (tx) => {
    await tx.execute(sql`select id from members where id = ${memberId} for update`);
    const [r] = await tx.select({ n: sql<number>`count(*)::int` }).from(t)
      .where(and(eq(t.memberId, memberId), eq(t.active, true), excludeId ? sql`${t.id} <> ${excludeId}` : undefined));
    if (r.n >= MAX_ACTIVE) return "full" as const;
    return fn(tx as unknown as typeof db);
  });
}

async function save(kind: Kind, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const t = table(kind);
  const id = form.get("id") ? Number(form.get("id")) : null;
  let memberId = Number(form.get("memberId") || user.memberId);
  if (id) {
    const [row] = await db.select({ memberId: t.memberId }).from(t).where(eq(t.id, id)).limit(1);
    if (!row) return { error: `That ${label(kind)} no longer exists.` };
    memberId = row.memberId;
  }
  if (!Number.isInteger(memberId) || !memberId) return { error: "Your login is not linked to a member profile yet. Ask the chapter admin." };
  if (!canManage(user, memberId)) return { error: `You can only change your own ${label(kind)}s.` };

  const raw = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string"));
  const parsed = (kind === "give" ? giveSchema : askSchema).safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { error: "Please check the highlighted fields.", fieldErrors };
  }
  const values = { ...parsed.data, updatedAt: new Date() };

  let savedId = id;
  if (id) {
    await db.update(t).set(values).where(eq(t.id, id));
  } else {
    const res = await withSlot(kind, memberId, null, async (tx) => {
      const [row] = await tx.insert(t).values({ ...values, memberId, active: true } as typeof t.$inferInsert).returning({ id: t.id });
      return row.id;
    });
    if (res === "full") return { error: `You already have ${MAX_ACTIVE} active ${label(kind)}s. Edit one, or make one inactive to free a slot.` };
    savedId = res;
  }
  await audit(user.id, id ? `${kind}_updated` : `${kind}_created`, kind, savedId!, { memberId });
  if (kind === "give") await refreshForGive(savedId!); else await refreshForAsk(savedId!);
  revalidatePath("/", "layout");
  const back = String(form.get("back") || "");
  redirect(back.startsWith("/") ? back : listPath(kind));
}

export async function saveGiveAction(_: FormState, form: FormData) { return save("give", form); }
export async function saveAskAction(_: FormState, form: FormData) { return save("ask", form); }

export type ToggleState = { error?: string } | undefined;

async function setActive(kind: Kind, form: FormData): Promise<ToggleState> {
  const user = await requireUser();
  const t = table(kind);
  const id = Number(form.get("id"));
  const active = form.get("active") === "true";
  const [row] = await db.select({ memberId: t.memberId }).from(t).where(eq(t.id, id)).limit(1);
  if (!row || !canManage(user, row.memberId)) return { error: "Not allowed." };
  if (active) {
    const res = await withSlot(kind, row.memberId, id, async (tx) => { await tx.update(t).set({ active: true, updatedAt: new Date() }).where(eq(t.id, id)); return true; });
    if (res === "full") return { error: `All ${MAX_ACTIVE} slots are in use. Make another ${label(kind)} inactive first.` };
  } else {
    await db.update(t).set({ active: false, updatedAt: new Date() }).where(eq(t.id, id));
  }
  await audit(user.id, `${kind}_${active ? "activated" : "deactivated"}`, kind, id);
  if (kind === "give") await refreshForGive(id); else await refreshForAsk(id);
  revalidatePath("/", "layout");
  return undefined;
}
export async function setGiveActiveAction(_: ToggleState, form: FormData) { return setActive("give", form); }
export async function setAskActiveAction(_: ToggleState, form: FormData) { return setActive("ask", form); }

async function remove(kind: Kind, form: FormData) {
  const user = await requireUser();
  const t = table(kind);
  const id = Number(form.get("id"));
  const [row] = await db.select({ memberId: t.memberId, active: t.active, title: t.title }).from(t).where(eq(t.id, id)).limit(1);
  if (!row || !canManage(user, row.memberId)) return;
  // Only inactive items can be deleted, and only when no member has acted on them yet.
  const used = await db.select({ id: schema.connectionRequests.id }).from(schema.connectionRequests)
    .where(kind === "give" ? eq(schema.connectionRequests.giveId, id) : eq(schema.connectionRequests.askId, id)).limit(1);
  if (row.active || used[0]) return;
  await db.delete(t).where(eq(t.id, id));
  await audit(user.id, `${kind}_deleted`, kind, id, { title: row.title });
  revalidatePath("/", "layout");
  redirect(listPath(kind));
}
export async function deleteGiveAction(form: FormData) { await remove("give", form); }
export async function deleteAskAction(form: FormData) { await remove("ask", form); }
