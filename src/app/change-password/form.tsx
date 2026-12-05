"use client";
import { useActionState } from "react";
import { changePasswordAction, type FormState } from "@/app/actions/auth";

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(changePasswordAction, undefined);
  return (
    <form action={action} className="space-y-4">
      <div><label htmlFor="current" className="label">Current password</label>
        <input id="current" name="current" type="password" autoComplete="current-password" className="field" required /></div>
      <div><label htmlFor="next" className="label">New password</label>
        <input id="next" name="next" type="password" autoComplete="new-password" className="field" minLength={8} required />
        <p className="mt-1 text-xs text-mute">At least 8 characters, with letters and a number.</p></div>
      <div><label htmlFor="confirm" className="label">Type the new password again</label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" className="field" required /></div>
      {state?.error && <p role="alert" className="rounded-xl bg-brand-soft px-3 py-2 text-sm font-medium text-brand">{state.error}</p>}
      <button disabled={pending} className="btn btn-primary w-full">{pending ? "Saving…" : "Save new password"}</button>
    </form>
  );
}
