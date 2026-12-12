// Shared by the admin import screen and the seed script. Keep free of Next-only imports.
import { eq, inArray, sql } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { db, schema } from "@/db";

export type ImportRow = {
  memberCode?: string; fullName: string; mobile: string; category: string; company: string;
  chapterRole?: string; designation?: string; email?: string; website?: string; location?: string; notes?: string;
};
export type CheckedRow = ImportRow & { issues: string[]; action: "create" | "update"; existingId?: number };

export function cleanMobile(v: string) {
  const d = (v || "").replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) return d.slice(2);
  if (d.length === 11 && d.startsWith("0")) return d.slice(1);
  return d;
}

const HEADERS: [keyof ImportRow, RegExp][] = [
  ["memberCode", /^(member[\s_-]*(id|code)|id|code)$/i],
  ["fullName", /name/i],
  ["mobile", /(mobile|phone|contact\s*no|whatsapp)/i],
  ["category", /(category|classification|business\s*type)/i],
  ["company", /(company|business\s*name|firm|organi[sz]ation)/i],
  ["chapterRole", /(role|position|head\s*table)/i],
  ["designation", /designation/i],
  ["email", /e-?mail/i],
  ["website", /(website|web|url)/i],
  ["location", /(location|address|city|area)/i],
  ["notes", /(notes?|flags?|remarks?)/i],
];

/** Maps a header row to field names; first matching pattern wins per column. */
export function mapHeaders(headers: string[]) {
  const used = new Set<string>();
  return headers.map((h) => {
    for (const [field, re] of HEADERS) {
      if (!used.has(field) && re.test(h.trim())) { used.add(field); return field; }
    }
    return null;
  });
}

export function rowsFromTable(table: string[][]): ImportRow[] {
  if (table.length < 2) return [];
  const map = mapHeaders(table[0]);
  return table.slice(1).filter((r) => r.some((c) => String(c ?? "").trim())).map((r) => {
    const o: Record<string, string> = {};
    map.forEach((f, i) => { if (f) o[f] = String(r[i] ?? "").trim(); });
    return { fullName: "", category: "", company: "", ...o, mobile: cleanMobile(o.mobile ?? "") } as ImportRow;
  });
}

export async function checkRows(rows: ImportRow[]): Promise<CheckedRow[]> {
  const mobiles = rows.map((r) => r.mobile).filter(Boolean);
  const codes = rows.map((r) => r.memberCode).filter(Boolean) as string[];
  const existing = mobiles.length || codes.length
    ? await db.select({ id: schema.members.id, code: schema.members.memberCode, mobile: schema.members.mobile, name: schema.members.fullName }).from(schema.members)
    : [];
  const count = new Map<string, number>();
  for (const m of mobiles) count.set(m, (count.get(m) ?? 0) + 1);
  return rows.map((r) => {
    const issues: string[] = [];
    if (!r.fullName) issues.push("Name missing");
    if (!r.mobile) issues.push("Mobile missing");
    else if (!/^\d{10}$/.test(r.mobile)) issues.push("Mobile should have 10 digits");
    if (r.mobile && (count.get(r.mobile) ?? 0) > 1) issues.push("Mobile repeated in this file");
    if (!r.category) issues.push("Category missing");
    if (!r.company) issues.push("Company missing");
    const byCode = r.memberCode ? existing.find((e) => e.code === r.memberCode) : undefined;
    const byMobile = !byCode && r.mobile ? existing.filter((e) => e.mobile === r.mobile) : [];
    const sameName = byMobile.find((e) => e.name.toLowerCase() === r.fullName.toLowerCase());
    const match = byCode ?? sameName;
    if (!match && byMobile.length) issues.push(`Mobile already used by ${byMobile.map((b) => b.name).join(", ")}`);
    return { ...r, issues, action: match ? "update" : "create", existingId: match?.id };
  });
}

async function catId(name: string) {
  if (!name) return null;
  const f = await db.select({ id: schema.categories.id }).from(schema.categories).where(sql`lower(${schema.categories.name}) = lower(${name})`).limit(1);
  if (f[0]) return f[0].id;
  return (await db.insert(schema.categories).values({ name }).returning({ id: schema.categories.id }))[0].id;
}
async function compId(name: string) {
  if (!name) return null;
  const f = await db.select({ id: schema.companies.id }).from(schema.companies).where(sql`lower(${schema.companies.name}) = lower(${name})`).limit(1);
  if (f[0]) return f[0].id;
  return (await db.insert(schema.companies).values({ name }).returning({ id: schema.companies.id }))[0].id;
}

async function nextCode() {
  const rows = await db.select({ code: schema.members.memberCode }).from(schema.members);
  const max = rows.reduce((a, r) => Math.max(a, Number(r.code.replace(/\D/g, "")) || 0), 0);
  return max + 1;
}

export type ImportResult = { created: number; updated: number; logins: number; loginsWaiting: number; skipped: { name: string; reason: string }[]; memberIds: Record<string, number> };

/** Writes rows. Rows with blocking issues (no name) are skipped; other issues are stored as review notes. */
export async function commitRows(rows: ImportRow[], initialPassword: string, opts: { roles?: Record<string, "admin" | "leadership" | "member"> } = {}): Promise<ImportResult> {
  // Without a starting password members are still saved; their logins are created later from Users and logins.
  const hash = initialPassword && initialPassword.length >= 6 ? await bcrypt.hash(initialPassword, 12) : null;
  const checked = await checkRows(rows);
  const res: ImportResult = { created: 0, updated: 0, logins: 0, loginsWaiting: 0, skipped: [], memberIds: {} };
  let code = await nextCode();
  for (const r of checked) {
    if (!r.fullName) { res.skipped.push({ name: "(no name)", reason: "Name missing" }); continue; }
    const notes = [r.notes, ...r.issues.filter((i) => i !== "Name missing")].filter(Boolean).join("; ") || null;
    const values = {
      fullName: r.fullName, mobile: r.mobile || null, categoryId: await catId(r.category), companyId: await compId(r.company),
      chapterRole: r.chapterRole || null, designation: r.designation || null, email: r.email || null,
      website: r.website || null, location: r.location || null, reviewFlags: notes, updatedAt: new Date(),
    };
    let memberId: number;
    if (r.action === "update" && r.existingId) {
      // A blank cell keeps what the member record already has (re-importing a short list must not wipe
      // head table roles, emails or review notes).
      const changes = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== null && v !== "")) as Partial<typeof values>;
      await db.update(schema.members).set({ ...changes, updatedAt: new Date() }).where(eq(schema.members.id, r.existingId));
      memberId = r.existingId; res.updated++;
      if (r.chapterRole) await syncHeadTableRole(memberId, r.chapterRole);
    } else {
      const memberCode = r.memberCode || `CNC-${String(code++).padStart(3, "0")}`;
      memberId = (await db.insert(schema.members).values({ ...values, memberCode }).returning({ id: schema.members.id }))[0].id;
      res.created++;
    }
    res.memberIds[r.memberCode || r.mobile || r.fullName] = memberId;
    // Login: one per unique mobile; a shared number gets a login only for the first member that claims it.
    const [mem] = await db.select({ userId: schema.members.userId }).from(schema.members).where(eq(schema.members.id, memberId));
    if (!mem.userId && /^\d{10}$/.test(r.mobile)) {
      const taken = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.mobile, r.mobile)).limit(1);
      const linked = taken[0] ? await db.select({ id: schema.members.id }).from(schema.members).where(eq(schema.members.userId, taken[0].id)).limit(1) : [];
      if (taken[0] && !linked[0]) {
        // a login created before its member record (the first admin): link it
        await db.update(schema.members).set({ userId: taken[0].id }).where(eq(schema.members.id, memberId));
      } else if (!taken[0] && !hash) {
        res.loginsWaiting++;
      } else if (!taken[0] && hash) {
        const role = opts.roles?.[r.mobile] ?? (r.chapterRole ? "leadership" : "member");
        const [u] = await db.insert(schema.users).values({ mobile: r.mobile, passwordHash: hash, role, mustChangePassword: true }).returning({ id: schema.users.id });
        await db.update(schema.members).set({ userId: u.id }).where(eq(schema.members.id, memberId));
        res.logins++;
      } else {
        await db.update(schema.members).set({ reviewFlags: [notes, "No login yet: mobile already used by another login"].filter(Boolean).join("; ") }).where(eq(schema.members.id, memberId));
      }
    }
  }
  return res;
}

export async function membersByIds(ids: number[]) {
  if (!ids.length) return [];
  return db.select({ id: schema.members.id, fullName: schema.members.fullName }).from(schema.members).where(inArray(schema.members.id, ids));
}

/** Keeps the login's role in step with the member's head table role. The admin role is never changed here. */
export async function syncHeadTableRole(memberId: number, chapterRole: string | null) {
  const [m] = await db.select({ userId: schema.members.userId }).from(schema.members).where(eq(schema.members.id, memberId)).limit(1);
  if (!m?.userId) return;
  const [u] = await db.select({ role: schema.users.role }).from(schema.users).where(eq(schema.users.id, m.userId)).limit(1);
  if (!u || u.role === "admin") return;
  const role = chapterRole ? "leadership" : "member";
  if (u.role !== role) await db.update(schema.users).set({ role, updatedAt: new Date() }).where(eq(schema.users.id, m.userId));
}
