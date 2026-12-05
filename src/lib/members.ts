import "server-only";
import { and, asc, eq, ilike, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";

const m = schema.members, c = schema.categories, co = schema.companies;

export const memberCols = {
  id: m.id, memberCode: m.memberCode, fullName: m.fullName, chapterRole: m.chapterRole,
  category: c.name, categoryId: m.categoryId, company: co.name, companyId: m.companyId,
  designation: m.designation, description: m.description, productsServices: m.productsServices,
  mobile: m.mobile, email: m.email, website: m.website, location: m.location,
  yearsInBusiness: m.yearsInBusiness, preferredReferrals: m.preferredReferrals,
  showMobile: m.showMobile, showEmail: m.showEmail, status: m.status, reviewFlags: m.reviewFlags,
  userId: m.userId, photoUpdatedAt: m.photoUpdatedAt, isDemo: m.isDemo,
};

export type MemberRow = Awaited<ReturnType<typeof getMember>> & {};

export async function listMembers(opts: { q?: string; categoryId?: number; includeInactive?: boolean } = {}) {
  const conds = [];
  if (!opts.includeInactive) conds.push(eq(m.status, "active"));
  if (opts.categoryId) conds.push(eq(m.categoryId, opts.categoryId));
  if (opts.q?.trim()) {
    const q = `%${opts.q.trim()}%`;
    conds.push(or(ilike(m.fullName, q), ilike(c.name, q), ilike(co.name, q), ilike(m.description, q), ilike(m.productsServices, q))!);
  }
  return db.select(memberCols).from(m)
    .leftJoin(c, eq(m.categoryId, c.id)).leftJoin(co, eq(m.companyId, co.id))
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(asc(m.fullName));
}

export async function getMember(id: number) {
  const rows = await db.select(memberCols).from(m)
    .leftJoin(c, eq(m.categoryId, c.id)).leftJoin(co, eq(m.companyId, co.id))
    .where(eq(m.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function categoriesInUse() {
  return db.select({ id: c.id, name: c.name, n: sql<number>`count(${m.id})::int` })
    .from(c).innerJoin(m, and(eq(m.categoryId, c.id), eq(m.status, "active")))
    .groupBy(c.id, c.name).orderBy(asc(c.name));
}

export async function upsertCategory(name: string | null | undefined) {
  const n = (name ?? "").trim();
  if (!n) return null;
  const found = await db.select({ id: c.id }).from(c).where(sql`lower(${c.name}) = lower(${n})`).limit(1);
  if (found[0]) return found[0].id;
  const [row] = await db.insert(c).values({ name: n }).returning({ id: c.id });
  return row.id;
}

export async function upsertCompany(name: string | null | undefined) {
  const n = (name ?? "").trim();
  if (!n) return null;
  const found = await db.select({ id: co.id }).from(co).where(sql`lower(${co.name}) = lower(${n})`).limit(1);
  if (found[0]) return found[0].id;
  const [row] = await db.insert(co).values({ name: n }).returning({ id: co.id });
  return row.id;
}

export function formatMobile(m?: string | null) {
  if (!m) return "";
  return m.length === 10 ? `${m.slice(0, 5)} ${m.slice(5)}` : m;
}

/** Profile completeness out of 100, from fields a member can fill in themselves. */
export function completeness(r: { photoUpdatedAt: Date | null; description: string | null; productsServices: string | null; designation: string | null; email: string | null; website: string | null; location: string | null; yearsInBusiness: number | null; preferredReferrals: string | null; category: string | null; company: string | null }) {
  const checks = [!!r.photoUpdatedAt, !!r.category, !!r.company, !!r.designation, !!r.description, !!r.productsServices, !!r.email, !!r.website, !!r.location, r.yearsInBusiness != null, !!r.preferredReferrals];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

export function toFormValues(r: NonNullable<Awaited<ReturnType<typeof getMember>>>) {
  return {
    id: r.id, fullName: r.fullName, mobile: r.mobile, category: r.category, company: r.company,
    chapterRole: r.chapterRole, status: r.status, reviewFlags: r.reviewFlags, designation: r.designation,
    description: r.description, productsServices: r.productsServices, email: r.email, website: r.website,
    location: r.location, yearsInBusiness: r.yearsInBusiness, preferredReferrals: r.preferredReferrals,
    showMobile: r.showMobile, showEmail: r.showEmail,
    photoUrl: r.photoUpdatedAt ? `/api/photo/${r.id}?v=${r.photoUpdatedAt.getTime()}` : null,
  };
}
