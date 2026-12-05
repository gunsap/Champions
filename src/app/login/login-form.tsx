"use client";
import { useActionState, useState } from "react";
import { loginAction, type FormState } from "@/app/actions/auth";

export function LoginForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(loginAction, undefined);
  const [show, setShow] = useState(false);
  const [mobile, setMobile] = useState("");
  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="mobile" className="label">Mobile number</label>
        <input id="mobile" name="mobile" value={mobile} onChange={(e) => setMobile(e.target.value)} inputMode="tel" autoComplete="username" placeholder="98400 12345" className="field" required />
      </div>
      <div>
        <label htmlFor="password" className="label">Password</label>
        <div className="relative">
          <input id="password" name="password" type={show ? "text" : "password"} autoComplete="current-password" className="field pr-20" required />
          <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-3 py-2 text-sm font-semibold text-navy">
            {show ? "Hide" : "Show"}
          </button>
        </div>
      </div>
      {state?.error && <p role="alert" className="rounded-xl bg-brand-soft px-3 py-2 text-sm font-medium text-brand">{state.error}</p>}
      <button disabled={pending} className="btn btn-primary w-full text-base">{pending ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}
