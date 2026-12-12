"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import ExcelJS from "exceljs";
import { db, schema } from "@/db";
import { requireRole, hashPassword, tempPassword } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { readPhoto } from "@/lib/photo";
import { rowsFromTable, checkRows, commitRows, type ImportRow, type CheckedRow, type ImportResult } from "@/lib/roster-import";

function parseCsv(text: string): string[][] {
  const out: string[][] = []; let row: string[] = []; let cell = ""; let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); out.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); out.push(row); }
  return out;
}

export async function parseImportAction(form: FormData): Promise<{ rows?: CheckedRow[]; error?: string }> {
  await requireRole("admin");
  const file = form.get("file");
  if (!file || typeof file === "string" || file.size === 0) return { error: "Choose an Excel or CSV file." };
  if (file.size > 4_000_000) return { error: "File is larger than 4 MB. Remove pictures or extra sheets and try again." };
  const name = file.name.toLowerCase();
  let table: string[][];
  try {
    if (name.endsWith(".csv")) table = parseCsv(new TextDecoder().decode(await file.arrayBuffer()).replace(/^﻿/, ""));
    else if (name.endsWith(".xlsx")) {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await file.arrayBuffer());
      const ws = wb.worksheets[0];
      table = [];
      ws.eachRow({ includeEmpty: false }, (r) => {
        const vals = (r.values as unknown[]).slice(1).map((v) => {
          if (v == null) return "";
          if (typeof v === "object" && v !== null && "text" in v) return String((v as { text: unknown }).text);
          if (typeof v === "object" && v !== null && "result" in v) return String((v as { result: unknown }).result ?? "");
          return String(v);
        });
        table.push(vals);
      });
    } else return { error: "Use a .xlsx or .csv file." };
  } catch {
    return { error: "Could not read that file. Save it as .xlsx or .csv and try again." };
  }
  const rows = rowsFromTable(table);
  if (!rows.length) return { error: "No member rows found. The first row should hold column names such as Name, Mobile, Category, Company." };
  if (rows.length > 300) return { error: "That file has more than 300 rows." };
  return { rows: await checkRows(rows) };
}

export async function recheckRowsAction(rows: ImportRow[]): Promise<CheckedRow[]> {
  await requireRole("admin");
  return checkRows(rows.slice(0, 300));
}

export async function commitImportAction(rows: ImportRow[]): Promise<{ result?: ImportResult; error?: string }> {
  const admin = await requireRole("admin");
  try {
    const clean = rows.slice(0, 300).map((r) => ({
      memberCode: r.memberCode?.slice(0, 20), fullName: String(r.fullName ?? "").trim().slice(0, 120), mobile: String(r.mobile ?? "").replace(/\D/g, "").slice(0, 12),
      category: String(r.category ?? "").trim().slice(0, 120), company: String(r.company ?? "").trim().slice(0, 160),
      chapterRole: r.chapterRole?.slice(0, 60), designation: r.designation?.slice(0, 120), email: r.email?.slice(0, 160),
      website: r.website?.slice(0, 200), location: r.location?.slice(0, 120), notes: r.notes?.slice(0, 500),
    }));
    const result = await commitRows(clean, process.env.INITIAL_PASSWORD ?? "");
    await audit(admin.id, "bulk_import", "member", undefined, { created: result.created, updated: result.updated, logins: result.logins });
    revalidatePath("/", "layout");
    return { result };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Import failed." };
  }
}

export async function uploadPhotoAction(form: FormData): Promise<{ ok?: boolean; error?: string }> {
  const admin = await requireRole("admin");
  const id = Number(form.get("memberId"));
  if (!Number.isInteger(id)) return { error: "Pick a member." };
  const photo = await readPhoto(form.get("photo"));
  if (!photo) return { error: "No photo." };
  if ("error" in photo) return { error: photo.error };
  await db.update(schema.members).set({ photo: photo.buf, photoMime: photo.mime, photoUpdatedAt: new Date() }).where(eq(schema.members.id, id));
  await audit(admin.id, "photo_uploaded", "member", id);
  revalidatePath("/", "layout");
  return { ok: true };
}

export type LoginState = { ok?: string; error?: string; tempPassword?: string; mobile?: string } | undefined;

async function userWithMember(userId: number) {
  const [r] = await db.select({ id: schema.users.id, mobile: schema.users.mobile, role: schema.users.role, name: schema.members.fullName })
    .from(schema.users).leftJoin(schema.members, eq(schema.members.userId, schema.users.id)).where(eq(schema.users.id, userId)).limit(1);
  return r;
}

export async function setRoleAction(_: LoginState, form: FormData): Promise<LoginState> {
  const admin = await requireRole("admin");
  const userId = Number(form.get("userId"));
  const role = String(form.get("role"));
  if (!["admin", "leadership", "member"].includes(role) || !Number.isInteger(userId)) return { error: "Pick a role." };
  if (userId === admin.id && role !== "admin") return { error: "You can't remove your own admin role." };
  const u = await userWithMember(userId);
  if (!u) return { error: "Login not found." };
  await db.update(schema.users).set({ role: role as "admin" | "leadership" | "member", updatedAt: new Date() }).where(eq(schema.users.id, userId));
  await audit(admin.id, "role_changed", "user", userId, { role });
  revalidatePath("/admin/users");
  return { ok: `${u.name ?? u.mobile} is now ${role === "leadership" ? "head table" : role}.` };
}

/** Sets a fresh one-time password, unlocks the login and signs the member out everywhere. */
export async function resetPasswordAction(_: LoginState, form: FormData): Promise<LoginState> {
  const admin = await requireRole("admin");
  const userId = Number(form.get("userId"));
  if (!Number.isInteger(userId)) return { error: "Login not found." };
  if (userId === admin.id) return { error: "Use Change password on My Business for your own login." };
  const u = await userWithMember(userId);
  if (!u) return { error: "Login not found." };
  const pw = tempPassword();
  await db.update(schema.users).set({ passwordHash: await hashPassword(pw), mustChangePassword: true, failedAttempts: 0, lockedUntil: null, updatedAt: new Date() }).where(eq(schema.users.id, userId));
  await db.delete(schema.sessions).where(eq(schema.sessions.userId, userId));
  await audit(admin.id, "password_reset", "user", userId);
  revalidatePath("/admin/users");
  return { ok: `Password reset for ${u.name ?? u.mobile}.`, tempPassword: pw, mobile: u.mobile };
}

export async function setActiveAction(_: LoginState, form: FormData): Promise<LoginState> {
  const admin = await requireRole("admin");
  const userId = Number(form.get("userId"));
  const active = form.get("active") === "true";
  if (!Number.isInteger(userId)) return { error: "Login not found." };
  if (userId === admin.id) return { error: "You can't disable your own login." };
  await db.update(schema.users).set({ active, updatedAt: new Date() }).where(eq(schema.users.id, userId));
  if (!active) await db.delete(schema.sessions).where(eq(schema.sessions.userId, userId));
  await audit(admin.id, active ? "login_enabled" : "login_disabled", "user", userId);
  revalidatePath("/admin/users");
  return { ok: active ? "Login enabled." : "Login disabled. The member has been signed out." };
}

export async function unlockAction(_: LoginState, form: FormData): Promise<LoginState> {
  const admin = await requireRole("admin");
  const userId = Number(form.get("userId"));
  if (!Number.isInteger(userId)) return { error: "Login not found." };
  await db.update(schema.users).set({ failedAttempts: 0, lockedUntil: null, updatedAt: new Date() }).where(eq(schema.users.id, userId));
  await audit(admin.id, "login_unlocked", "user", userId);
  revalidatePath("/admin/users");
  return { ok: "Unlocked. The member can sign in again now." };
}

/** Creates a login with a one-time password shown to the admin (no dependency on the starting password). */
export async function createLoginAction(_: LoginState, form: FormData): Promise<LoginState> {
  const admin = await requireRole("admin");
  const memberId = Number(form.get("memberId"));
  if (!Number.isInteger(memberId)) return { error: "Member not found." };
  const [m] = await db.select().from(schema.members).where(eq(schema.members.id, memberId)).limit(1);
  if (!m) return { error: "Member not found." };
  if (m.userId) return { error: "This member already has a login." };
  if (!m.mobile || !/^\d{10}$/.test(m.mobile)) return { error: "Add a 10-digit mobile number to the member's profile first." };
  const [taken] = await db.select({ id: schema.users.id, name: schema.members.fullName }).from(schema.users)
    .leftJoin(schema.members, eq(schema.members.userId, schema.users.id)).where(eq(schema.users.mobile, m.mobile)).limit(1);
  if (taken) return { error: `${m.mobile} is already the login of ${taken.name ?? "another user"}. Correct this member's mobile number on their profile, then create the login.` };
  const pw = tempPassword();
  const [u] = await db.insert(schema.users).values({ mobile: m.mobile, passwordHash: await hashPassword(pw), role: m.chapterRole ? "leadership" : "member", mustChangePassword: true }).returning({ id: schema.users.id });
  await db.update(schema.members).set({ userId: u.id }).where(eq(schema.members.id, memberId));
  await audit(admin.id, "login_created", "user", u.id, { memberId });
  revalidatePath("/admin/users");
  revalidatePath(`/admin/members/${memberId}`);
  return { ok: `Login created for ${m.fullName}.`, tempPassword: pw, mobile: m.mobile };
}

export async function createMemberAction(form: FormData) {
  await requireRole("admin");
  const row: ImportRow = {
    fullName: String(form.get("fullName") ?? "").trim(), mobile: String(form.get("mobile") ?? "").replace(/\D/g, ""),
    category: String(form.get("category") ?? "").trim(), company: String(form.get("company") ?? "").trim(),
  };
  if (!row.fullName) return;
  const res = await commitImportAction([row]);
  const id = res.result ? Object.values(res.result.memberIds)[0] : undefined;
  redirect(id ? `/admin/members/${id}` : "/admin");
}
