import { cache } from "react";
import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { and, eq, gt } from "drizzle-orm";
import { db, schema } from "@/db";

export const SESSION_COOKIE = "cc_session";
const SESSION_DAYS = 30;
const MAX_FAILED = 5;
const LOCK_MINUTES = 15;
let DUMMY_HASH: string | undefined; // equalises timing for unknown numbers

export type Role = "admin" | "leadership" | "member";
export type CurrentUser = {
  id: number;
  mobile: string;
  role: Role;
  mustChangePassword: boolean;
  memberId: number | null;
  fullName: string;
};

const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

export function normaliseMobile(input: string): string {
  const digits = (input || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
}

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 12);
}

export function passwordProblem(pw: string): string | null {
  if (pw.length < 8) return "Use at least 8 characters.";
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return "Use letters and at least one number.";
  return null;
}

export async function createSession(userId: number) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await db.insert(schema.sessions).values({ id: hashToken(token), userId, expiresAt });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.delete(schema.sessions).where(eq(schema.sessions.id, hashToken(token)));
  jar.delete(SESSION_COOKIE);
}

/** Cached per request, so the layout and the page share one session lookup. */
export const getCurrentUser = cache(async function getCurrentUser(): Promise<CurrentUser | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const rows = await db
    .select({
      id: schema.users.id,
      mobile: schema.users.mobile,
      role: schema.users.role,
      mustChangePassword: schema.users.mustChangePassword,
      active: schema.users.active,
      memberId: schema.members.id,
      fullName: schema.members.fullName,
    })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.sessions.userId, schema.users.id))
    .leftJoin(schema.members, eq(schema.members.userId, schema.users.id))
    .where(and(eq(schema.sessions.id, hashToken(token)), gt(schema.sessions.expiresAt, new Date())))
    .limit(1);
  const r = rows[0];
  if (!r || !r.active) return null;
  return {
    id: r.id,
    mobile: r.mobile,
    role: r.role,
    mustChangePassword: r.mustChangePassword,
    memberId: r.memberId ?? null,
    fullName: r.fullName ?? r.mobile,
  };
});

/** Use in every page and action that needs a signed-in user. */
export async function requireUser(opts: { allowPasswordChange?: boolean } = {}) {
  const u = await getCurrentUser();
  if (!u) redirect("/login");
  if (u.mustChangePassword && !opts.allowPasswordChange) redirect("/change-password");
  return u;
}

export async function requireRole(...roles: Role[]) {
  const u = await requireUser();
  if (!roles.includes(u.role)) redirect("/");
  return u;
}

export const isLeadership = (u: CurrentUser) => u.role === "admin" || u.role === "leadership";

export async function verifyLogin(mobileInput: string, password: string) {
  const mobile = normaliseMobile(mobileInput);
  const [u] = await db.select().from(schema.users).where(eq(schema.users.mobile, mobile)).limit(1);
  if (!u || !u.active) {
    await bcrypt.compare(password, (DUMMY_HASH ??= bcrypt.hashSync("not-a-real-password", 12)));
    return { ok: false as const, error: "Mobile number or password is incorrect." };
  }
  if (u.lockedUntil && u.lockedUntil > new Date()) {
    return { ok: false as const, error: `Too many attempts. Try again after ${LOCK_MINUTES} minutes.` };
  }
  const good = await bcrypt.compare(password, u.passwordHash);
  if (!good) {
    const failed = u.failedAttempts + 1;
    await db.update(schema.users).set({
      failedAttempts: failed >= MAX_FAILED ? 0 : failed,
      lockedUntil: failed >= MAX_FAILED ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null,
    }).where(eq(schema.users.id, u.id));
    return { ok: false as const, error: "Mobile number or password is incorrect." };
  }
  await db.update(schema.users).set({ failedAttempts: 0, lockedUntil: null, lastLoginAt: new Date() })
    .where(eq(schema.users.id, u.id));
  return { ok: true as const, user: u };
}
