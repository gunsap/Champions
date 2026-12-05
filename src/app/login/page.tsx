import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in · Champions Connect" };

export default async function LoginPage() {
  const u = await getCurrentUser();
  if (u) redirect(u.mustChangePassword ? "/change-password" : "/");
  return (
    <div className="flex min-h-dvh flex-col bg-navy">
      <div className="safe-top px-6 pb-10 pt-12 text-white">
        <div className="mx-auto max-w-sm">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand font-display text-xl font-extrabold">CN</div>
          <h1 className="mt-6 font-display text-[34px] font-extrabold leading-[1.05] tracking-tight">Champions Connect</h1>
          <p className="mt-2 text-white/75">Gives, Asks and referrals for BNI Chennai North Champions.</p>
        </div>
      </div>
      <div className="flex-1 rounded-t-[28px] bg-canvas px-6 pb-10 pt-8">
        <div className="mx-auto max-w-sm">
          <LoginForm />
          <p className="mt-6 text-center text-sm text-mute">First time here? Use your mobile number and the starting password your chapter admin shared. You will set your own password next.</p>
          <p className="mt-2 text-center text-sm text-mute">Forgot your password? Ask the chapter admin to reset it.</p>
        </div>
      </div>
    </div>
  );
}
