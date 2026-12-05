"use server";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { db, schema } from "@/db";
import { createSession, destroySession, verifyLogin, requireUser, hashPassword, passwordProblem } from "@/lib/auth";
import { audit } from "@/lib/audit";

export type FormState = { error?: string; ok?: string } | undefined;

export async function loginAction(_: FormState, form: FormData): Promise<FormState> {
  const mobile = String(form.get("mobile") ?? "");
  const password = String(form.get("password") ?? "");
  if (!mobile || !password) return { error: "Enter your mobile number and password." };
  const res = await verifyLogin(mobile, password);
  if (!res.ok) return { error: res.error };
  await createSession(res.user.id);
  await audit(res.user.id, "login", "user", res.user.id);
  redirect(res.user.mustChangePassword ? "/change-password" : "/");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}

export async function changePasswordAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser({ allowPasswordChange: true });
  const current = String(form.get("current") ?? "");
  const next = String(form.get("next") ?? "");
  const confirm = String(form.get("confirm") ?? "");
  const [u] = await db.select().from(schema.users).where(eq(schema.users.id, user.id)).limit(1);
  if (!u || !(await bcrypt.compare(current, u.passwordHash))) return { error: "Your current password is not right." };
  const problem = passwordProblem(next);
  if (problem) return { error: problem };
  if (next !== confirm) return { error: "The two new passwords do not match." };
  if (next === current) return { error: "Choose a password different from the current one." };
  await db.update(schema.users).set({ passwordHash: await hashPassword(next), mustChangePassword: false, updatedAt: new Date() })
    .where(eq(schema.users.id, user.id));
  await audit(user.id, "password_changed", "user", user.id);
  redirect("/");
}
