"use client";
import { startTransition, useActionState, useState } from "react";
import { ClashDialog } from "@/components/clash-dialog";
import { proposeTimeAction, type O2OState } from "@/app/actions/one-to-ones";

export function ProposeTime({ id, date, time, today, label }: { id: number; date: string; time: string; today: string; label: string }) {
  const [state, action, pending] = useActionState<O2OState, FormData>(proposeTimeAction, undefined);
  const [open, setOpen] = useState(false);
  const [d, setD] = useState(date), [t, setT] = useState(time);
  const [dismissed, setDismissed] = useState<O2OState>(undefined);
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="btn btn-soft flex-1">{label}</button>;
  return (
    <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }} autoComplete="off" className="w-full space-y-2 rounded-xl bg-canvas p-3">
      <input type="hidden" name="id" value={id} />
      {state?.clash && dismissed !== state && (
        <ClashDialog clash={state.clash} onClose={() => setDismissed(state)} onPick={(nd, nt) => { setD(nd); setT(nt); setDismissed(state); }} />
      )}
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <input aria-label="New date" type="date" name="date" value={d} onChange={(e) => setD(e.target.value)} min={today} required className="field" />
        <input aria-label="New time" type="time" name="time" value={t} onChange={(e) => setT(e.target.value)} step={900} required className="field w-[7.5rem]" />
      </div>
      <input name="note" maxLength={300} className="field" placeholder="Note (optional)" aria-label="Note" />
      {state?.error && <p role="alert" className="text-sm font-semibold text-brand">{state.error}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setOpen(false)} className="btn btn-soft bg-white">Cancel</button>
        <button disabled={pending} className="btn btn-navy">{pending ? "Sending…" : "Send new time"}</button>
      </div>
    </form>
  );
}
