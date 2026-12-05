import { requireUser } from "@/lib/auth";
import { ChangePasswordForm } from "./form";
import { logoutAction } from "@/app/actions/auth";

export const metadata = { title: "Set your password · Champions Connect" };

export default async function ChangePasswordPage() {
  const user = await requireUser({ allowPasswordChange: true });
  return (
    <div className="safe-top mx-auto min-h-dvh max-w-sm px-6 pb-10">
      <h1 className="mt-8 font-display text-[30px] font-extrabold leading-tight">{user.mustChangePassword ? "Set your own password" : "Change password"}</h1>
      <p className="mb-6 mt-2 text-mute">{user.mustChangePassword ? `Welcome, ${user.fullName}. Replace the starting password with one only you know.` : "Choose a new password."}</p>
      <ChangePasswordForm />
      <form action={logoutAction} className="mt-6 text-center"><button className="text-sm font-semibold text-mute underline">Sign out</button></form>
    </div>
  );
}
