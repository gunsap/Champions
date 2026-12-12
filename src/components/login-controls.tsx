"use client";
import { useActionState, useState } from "react";
import { setRoleAction, resetPasswordAction, setActiveAction, unlockAction, createLoginAction, type LoginState } from "@/app/actions/admin";

const ROLE_LABEL = { admin: "Admin", leadership: "Head table", member: "Member" } as const;
type Role = keyof typeof ROLE_LABEL;

function Feedback({ s }: { s: LoginState }) {
  if (!s) return null;
  if (s.error) return <p role="alert" className="mt-2 rounded-xl bg-brand-soft px-3 py-2 text-xs font-semibold text-brand">{s.error}</p>;
  return <p role="status" className="mt-2 rounded-xl bg-good-soft px-3 py-2 text-xs font-semibold text-good">{s.ok}</p>;
}

/** Shows a one-time password once, with copy and WhatsApp share. It is never stored in readable form. */
function TempPassword({ s, name }: { s: LoginState; name: string }) {
  const [copied, setCopied] = useState(false);
  if (!s?.tempPassword) return null;
  const msg = `Hi ${name}, your Champions Connect login is ready.\nMobile: ${s.mobile}\nOne-time password: ${s.tempPassword}\nYou'll be asked to set your own password after signing in.`;
  return (
    <div className="mt-2 rounded-xl border border-good bg-good-soft p-3">
      <div className="text-xs text-good">One-time password for {s.mobile}</div>
      <div className="mt-1 flex items-center gap-2">
        <code className="select-all font-display text-xl font-extrabold tracking-wider text-ink" data-testid="temp-password">{s.tempPassword}</code>
        <button type="button" onClick={() => { navigator.clipboard?.writeText(s.tempPassword!); setCopied(true); }} className="btn btn-soft min-h-9 px-3 text-xs">{copied ? "Copied" : "Copy"}</button>
        <a href={`https://wa.me/91${s.mobile}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer" className="btn btn-soft min-h-9 px-3 text-xs">WhatsApp</a>
      </div>
      <p className="mt-1 text-[11px] text-mute">Shown only now. The member must set their own password after signing in.</p>
    </div>
  );
}

export function LoginControls({ userId, role, active, locked, isMe, name }: { userId: number; role: Role; active: boolean; locked: boolean; isMe: boolean; name: string }) {
  const [roleS, roleA, roleP] = useActionState<LoginState, FormData>(setRoleAction, undefined);
  const [resetS, resetA, resetP] = useActionState<LoginState, FormData>(resetPasswordAction, undefined);
  const [actS, actA, actP] = useActionState<LoginState, FormData>(setActiveAction, undefined);
  const [lockS, lockA, lockP] = useActionState<LoginState, FormData>(unlockAction, undefined);
  const last = [roleS, resetS, actS, lockS];
  return (
    <div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <form action={roleA} className="flex items-center gap-1.5">
          <input type="hidden" name="userId" value={userId} />
          {/* key: remount after a save so the menu shows the saved role, not the one it started with */}
          <select key={role} name="role" defaultValue={role} aria-label={`Role for ${name}`} className="field min-h-10 w-auto py-1.5 text-sm" disabled={isMe}>
            {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          {!isMe && <button disabled={roleP} className="btn btn-soft min-h-10 px-3 text-xs">{roleP ? "…" : "Set"}</button>}
        </form>
        {!isMe && (
          <form action={resetA} onSubmit={(e) => { if (!confirm(`Reset the password for ${name}? They will be signed out and need the new one-time password.`)) e.preventDefault(); }}>
            <input type="hidden" name="userId" value={userId} />
            <button disabled={resetP} className="btn btn-soft min-h-10 px-3 text-xs">{resetP ? "Resetting…" : "Reset password"}</button>
          </form>
        )}
        {locked && <form action={lockA}><input type="hidden" name="userId" value={userId} /><button disabled={lockP} className="btn btn-soft min-h-10 px-3 text-xs">Unlock</button></form>}
        {!isMe && (
          <form action={actA}>
            <input type="hidden" name="userId" value={userId} />
            <input type="hidden" name="active" value={String(!active)} />
            <button disabled={actP} className="btn btn-soft min-h-10 px-3 text-xs">{active ? "Disable login" : "Enable login"}</button>
          </form>
        )}
      </div>
      {last.map((s, i) => <Feedback key={i} s={s} />)}
      <TempPassword s={resetS} name={name} />
    </div>
  );
}

export function CreateLogin({ memberId, name, hasMobile }: { memberId: number; name: string; hasMobile: boolean }) {
  const [s, a, p] = useActionState<LoginState, FormData>(createLoginAction, undefined);
  if (s?.tempPassword) return <><Feedback s={s} /><TempPassword s={s} name={name} /></>;
  return (
    <div className="mt-3">
      <form action={a} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="memberId" value={memberId} />
        <button disabled={p} className="btn btn-soft min-h-10 px-3 text-xs">{p ? "Creating…" : "Create login"}</button>
        {!hasMobile && <span className="text-xs text-mute">Add a 10-digit mobile number to the profile first.</span>}
      </form>
      <Feedback s={s} />
    </div>
  );
}
