"use server";
import { revalidatePath } from "next/cache";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { requireUser, normaliseMobile } from "@/lib/auth";
import { upsertCategory, upsertCompany } from "@/lib/members";
import { readPhoto } from "@/lib/photo";
import { audit } from "@/lib/audit";
import { syncHeadTableRole } from "@/lib/roster-import";

export type SaveState = { error?: string; ok?: string } | undefined;

const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : null));
const selfFields = z.object({
  designation: opt(120), description: opt(600), productsServices: opt(1000),
  email: z.string().trim().max(160).optional().transform((v) => (v ? v : null)).refine((v) => !v || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), "Check the email address."),
  website: opt(200), location: opt(120), preferredReferrals: opt(400),
  yearsInBusiness: z.string().trim().optional().transform((v) => (v ? Number(v) : null)).refine((v) => v === null || (Number.isInteger(v) && v >= 0 && v <= 80), "Years in business should be a whole number."),
  showMobile: z.string().optional().transform((v) => v === "on"),
  showEmail: z.string().optional().transform((v) => v === "on"),
});
const adminFields = z.object({
  fullName: z.string().trim().min(2, "Enter the member's name.").max(120),
  mobile: z.string().optional().transform((v) => (v ? normaliseMobile(v) : null)).refine((v) => !v || /^\d{10}$/.test(v), "Mobile number should have 10 digits."),
  category: opt(120), company: opt(160), chapterRole: opt(60),
  status: z.enum(["active", "inactive"]),
  reviewFlags: opt(500),
});

export async function saveMemberAction(_: SaveState, form: FormData): Promise<SaveState> {
  const user = await requireUser();
  const id = Number(form.get("memberId"));
  const isAdmin = user.role === "admin";
  if (!Number.isInteger(id) || (!isAdmin && id !== user.memberId)) return { error: "You can only edit your own profile." };
  const [current] = await db.select().from(schema.members).where(eq(schema.members.id, id)).limit(1);
  if (!current) return { error: "Member not found." };

  const raw = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string"));
  const s = selfFields.safeParse(raw);
  if (!s.success) return { error: s.error.issues[0].message };
  const update: Partial<typeof schema.members.$inferInsert> = { ...s.data, updatedAt: new Date() };

  if (isAdmin) {
    const a = adminFields.safeParse(raw);
    if (!a.success) return { error: a.error.issues[0].message };
    if (id === user.memberId && a.data.status === "inactive") return { error: "You can't mark your own profile inactive." };
    update.fullName = a.data.fullName;
    update.mobile = a.data.mobile;
    update.categoryId = await upsertCategory(a.data.category);
    update.companyId = await upsertCompany(a.data.company);
    update.chapterRole = a.data.chapterRole;
    update.status = a.data.status;
    update.reviewFlags = a.data.reviewFlags;
    if (current.userId && a.data.mobile && a.data.mobile !== current.mobile) {
      const taken = await db.select({ id: schema.users.id }).from(schema.users)
        .where(and(eq(schema.users.mobile, a.data.mobile), ne(schema.users.id, current.userId))).limit(1);
      if (taken[0]) return { error: "Another login already uses that mobile number." };
      await db.update(schema.users).set({ mobile: a.data.mobile, updatedAt: new Date() }).where(eq(schema.users.id, current.userId));
    }
    if (current.userId && current.status !== a.data.status) {
      const active = a.data.status === "active";
      await db.update(schema.users).set({ active, updatedAt: new Date() }).where(eq(schema.users.id, current.userId));
      if (!active) await db.delete(schema.sessions).where(eq(schema.sessions.userId, current.userId));
    }
  }

  const photo = await readPhoto(form.get("photo"));
  if (photo && "error" in photo) return { error: photo.error };
  if (photo) Object.assign(update, { photo: photo.buf, photoMime: photo.mime, photoUpdatedAt: new Date() });

  await db.update(schema.members).set(update).where(eq(schema.members.id, id));
  if (isAdmin && (update.chapterRole ?? null) !== (current.chapterRole ?? null)) await syncHeadTableRole(id, update.chapterRole ?? null);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { photo: _p, ...logged } = update;
  await audit(user.id, "member_updated", "member", id, { fields: Object.keys(logged), photo: !!photo });
  revalidatePath("/", "layout");
  return { ok: "Saved." };
}
