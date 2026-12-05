import "server-only";
import { and, asc, desc, eq, ilike, isNotNull, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";

export const MAX_ACTIVE = 5;
const g = schema.gives, a = schema.asks, m = schema.members, c = schema.categories, co = schema.companies;

const owner = { memberId: m.id, memberName: m.fullName, memberCategory: c.name, memberCompany: co.name, memberPhotoAt: m.photoUpdatedAt };

export type ListFilter = { q?: string; industry?: string; category?: string; designation?: string; memberId?: number; includeInactive?: boolean };

function textFilter(cols: Parameters<typeof ilike>[0][], q?: string) {
  if (!q?.trim()) return undefined;
  const p = `%${q.trim()}%`;
  return or(...cols.map((col) => ilike(col, p)));
}

export async function listGives(f: ListFilter = {}) {
  return db.select({ ...owner, id: g.id, title: g.title, description: g.description, industry: g.industry, category: g.category,
    targetDesignation: g.targetDesignation, targetCompanyType: g.targetCompanyType, geography: g.geography, keywords: g.keywords,
    assistanceType: g.assistanceType, availability: g.availability, active: g.active, updatedAt: g.updatedAt })
    .from(g).innerJoin(m, eq(g.memberId, m.id)).leftJoin(c, eq(m.categoryId, c.id)).leftJoin(co, eq(m.companyId, co.id))
    .where(and(
      f.includeInactive ? undefined : eq(g.active, true),
      eq(m.status, "active"),
      f.memberId ? eq(g.memberId, f.memberId) : undefined,
      f.industry ? eq(g.industry, f.industry) : undefined,
      f.category ? or(eq(g.category, f.category), eq(c.name, f.category)) : undefined,
      f.designation ? ilike(g.targetDesignation, `%${f.designation}%`) : undefined,
      textFilter([g.title, g.description, g.keywords, g.targetDesignation, g.industry, m.fullName, co.name, c.name], f.q),
    ))
    .orderBy(f.memberId ? desc(g.active) : desc(g.updatedAt), desc(g.updatedAt));
}

export async function listAsks(f: ListFilter = {}) {
  return db.select({ ...owner, id: a.id, title: a.title, description: a.description, industry: a.industry, category: a.category,
    targetCompany: a.targetCompany, targetDesignation: a.targetDesignation, geography: a.geography, keywords: a.keywords,
    expectedIntro: a.expectedIntro, priority: a.priority, requiredBy: a.requiredBy, active: a.active, updatedAt: a.updatedAt })
    .from(a).innerJoin(m, eq(a.memberId, m.id)).leftJoin(c, eq(m.categoryId, c.id)).leftJoin(co, eq(m.companyId, co.id))
    .where(and(
      f.includeInactive ? undefined : eq(a.active, true),
      eq(m.status, "active"),
      f.memberId ? eq(a.memberId, f.memberId) : undefined,
      f.industry ? eq(a.industry, f.industry) : undefined,
      f.category ? or(eq(a.category, f.category), eq(c.name, f.category)) : undefined,
      f.designation ? ilike(a.targetDesignation, `%${f.designation}%`) : undefined,
      textFilter([a.title, a.description, a.keywords, a.targetDesignation, a.targetCompany, a.industry, m.fullName, co.name, c.name], f.q),
    ))
    .orderBy(f.memberId ? desc(a.active) : sql`case ${a.priority} when 'high' then 0 when 'medium' then 1 else 2 end`, desc(a.updatedAt));
}

export type GiveItem = Awaited<ReturnType<typeof listGives>>[number];
export type AskItem = Awaited<ReturnType<typeof listAsks>>[number];

export async function getGive(id: number) { return (await db.select().from(g).where(eq(g.id, id)).limit(1))[0] ?? null; }
export async function getAsk(id: number) { return (await db.select().from(a).where(eq(a.id, id)).limit(1))[0] ?? null; }

/** Distinct filter values across active Gives or Asks. */
export async function filterOptions(kind: "gives" | "asks") {
  const t = kind === "gives" ? g : a;
  const [inds, cats, desigs] = await Promise.all([
    db.selectDistinct({ v: t.industry }).from(t).where(and(eq(t.active, true), isNotNull(t.industry))).orderBy(asc(t.industry)),
    db.selectDistinct({ v: c.name }).from(t).innerJoin(m, eq(t.memberId, m.id)).innerJoin(c, eq(m.categoryId, c.id)).where(eq(t.active, true)).orderBy(asc(c.name)),
    db.selectDistinct({ v: t.targetDesignation }).from(t).where(and(eq(t.active, true), isNotNull(t.targetDesignation))).orderBy(asc(t.targetDesignation)),
  ]);
  const clean = (r: { v: string | null }[]) => [...new Set(r.map((x) => x.v?.trim()).filter((x): x is string => !!x))];
  return { industries: clean(inds), categories: clean(cats), designations: clean(desigs) };
}

export async function slotCounts(memberId: number) {
  const [gs] = await db.select({ active: sql<number>`count(*) filter (where ${g.active})::int`, inactive: sql<number>`count(*) filter (where not ${g.active})::int` }).from(g).where(eq(g.memberId, memberId));
  const [as] = await db.select({ active: sql<number>`count(*) filter (where ${a.active})::int`, inactive: sql<number>`count(*) filter (where not ${a.active})::int` }).from(a).where(eq(a.memberId, memberId));
  return { gives: gs, asks: as };
}

/* Suggestion lists for the forms: free text is allowed, these just help consistency (and matching). */
export const INDUSTRIES = ["Automobile", "Banking & Finance", "Construction", "Education", "Electrical & Energy", "Events", "Export & Import", "FMCG", "Healthcare", "Hospitality", "Insurance", "IT & Software", "Legal", "Logistics", "Manufacturing", "Marketing & Media", "Pharma", "Real Estate", "Retail", "Textiles", "Travel"];
export const DESIGNATIONS = ["Owner / Founder", "CEO / MD", "Director", "CFO / Finance Head", "CTO / IT Head", "HR Head", "Purchase / Procurement Head", "Operations Head", "Marketing Head", "Admin Head", "Hospital Administrator", "Principal / Correspondent", "Builder / Promoter"];
export const COMPANY_TYPES = ["MSME", "Large enterprise", "Startup", "Manufacturing unit", "Hospital / Clinic", "School / College", "Builder / Developer", "Retail chain", "Professional firm", "Government / PSU"];
export const ASSISTANCE = ["Introduction", "Referral", "Advice / Information", "Partnership", "Event or platform access", "Other"];
