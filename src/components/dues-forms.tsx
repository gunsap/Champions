"use client";
import { useActionState, useState } from "react";
import { raiseQuarterFeeAction, addRenewalAction, recordPaymentAction, saveDueSettingsAction, removeDueAction, type DuesState } from "@/app/actions/dues";
import { PAYMENT_MODES, type Quarter } from "@/lib/dues-core";

function Msg({ s }: { s: DuesState }) {
  if (s?.error) return <p role="alert" className="rounded-xl bg-brand-soft px-3 py-2 text-sm font-semibold text-brand">{s.error}</p>;
  if (s?.ok) return <p role="status" className="rounded-xl bg-good-soft px-3 py-2 text-sm font-semibold text-good">{s.ok}</p>;
  return null;
}

export function RaiseFeeForm({ quarters, current, fee }: { quarters: Quarter[]; current: string; fee: number }) {
  const [s, a, p] = useActionState<DuesState, FormData>(raiseQuarterFeeAction, undefined);
  const [q, setQ] = useState(current);
  const start = quarters.find((x) => x.key === q)?.start ?? "";
  return (
    <form action={a} className="card space-y-3 p-4">
      <h2 className="font-display text-[15px] font-bold">Raise quarterly meeting fee</h2>
      <p className="text-xs text-mute">Adds the fee for every active member who doesn&apos;t have it for that quarter yet. Safe to run again after adding members.</p>
      <div className="grid grid-cols-2 gap-2">
        <div><label htmlFor="quarter" className="label">Quarter</label>
          <select id="quarter" name="quarter" value={q} onChange={(e) => setQ(e.target.value)} className="field">
            {quarters.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
          </select></div>
        <div><label htmlFor="feeAmount" className="label">Amount (₹)</label>
          <input id="feeAmount" name="amount" type="number" min={1} step={1} defaultValue={fee} className="field" required /></div>
      </div>
      <div><label htmlFor="feeDue" className="label">Pay by</label>
        <input key={start} id="feeDue" name="dueDate" type="date" defaultValue={start} className="field" required /></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="notify" defaultChecked /> Notify members in the app</label>
      <Msg s={s} />
      <button disabled={p} className="btn btn-primary w-full">{p ? "Raising…" : "Raise fee"}</button>
    </form>
  );
}

export function RenewalForm({ members, fee }: { members: { id: number; name: string }[]; fee: number | null }) {
  const [s, a, p] = useActionState<DuesState, FormData>(addRenewalAction, undefined);
  return (
    <form action={a} className="card space-y-3 p-4">
      <h2 className="font-display text-[15px] font-bold">Add membership renewal</h2>
      <div><label htmlFor="renMember" className="label">Member</label>
        <select id="renMember" name="memberId" className="field" required defaultValue="">
          <option value="" disabled>Pick a member</option>
          <option value="all">All active members</option>
          {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select></div>
      <div className="grid grid-cols-2 gap-2">
        <div><label htmlFor="renAmount" className="label">Amount (₹)</label>
          <input id="renAmount" name="amount" type="number" min={1} step={1} defaultValue={fee ?? undefined} className="field" required /></div>
        <div><label htmlFor="renDue" className="label">Renewal due</label>
          <input id="renDue" name="dueDate" type="date" className="field" required /></div>
      </div>
      <div><label htmlFor="renNotes" className="label">Note (optional)</label>
        <input id="renNotes" name="notes" maxLength={300} placeholder="e.g. 2-year renewal, includes GST" className="field" /></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="notify" defaultChecked /> Notify the member in the app</label>
      <Msg s={s} />
      <button disabled={p} className="btn btn-navy w-full">{p ? "Adding…" : "Add renewal"}</button>
    </form>
  );
}

export function FeeSettingsForm({ fee }: { fee: number }) {
  const [s, a, p] = useActionState<DuesState, FormData>(saveDueSettingsAction, undefined);
  return (
    <form action={a} className="card space-y-3 p-4">
      <h2 className="font-display text-[15px] font-bold">Default quarterly fee</h2>
      <div className="flex items-center gap-2">
        <label htmlFor="meetingFee" className="sr-only">Quarterly fee in rupees</label>
        <span className="text-sm text-mute">₹</span><input id="meetingFee" name="meetingFee" type="number" min={1} step={1} defaultValue={fee} className="field" required />
        <button disabled={p} className="btn btn-soft">Save</button>
      </div>
      <p className="text-xs text-mute">Changing it doesn&apos;t alter dues already raised.</p>
      <Msg s={s} />
    </form>
  );
}

export function PaymentForm({ id, balance, today, name }: { id: number; balance: number; today: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [s, a, p] = useActionState<DuesState, FormData>(recordPaymentAction, undefined);
  if (!open) return (
    <div className="space-y-2">
      {s?.ok && <Msg s={s} />}
      <button type="button" onClick={() => setOpen(true)} className="btn btn-soft min-h-10 px-3 text-xs" aria-label={`Record payment for ${name}`}>Record payment</button>
    </div>
  );
  return (
    <form action={a} className="order-last mt-1 w-full space-y-2 rounded-xl bg-canvas p-3">
      <input type="hidden" name="id" value={id} />
      <div className="grid grid-cols-2 gap-2">
        <div><label htmlFor={`amt${id}`} className="label">Amount (₹)</label><input id={`amt${id}`} name="amount" type="number" min={1} max={balance} step={1} defaultValue={balance} className="field" required /></div>
        <div><label htmlFor={`on${id}`} className="label">Paid on</label><input id={`on${id}`} name="paidOn" type="date" max={today} defaultValue={today} className="field" required /></div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div><label htmlFor={`mode${id}`} className="label">Paid by</label>
          <select id={`mode${id}`} name="mode" className="field" defaultValue="UPI">{PAYMENT_MODES.map((m) => <option key={m}>{m}</option>)}</select></div>
        <div><label htmlFor={`ref${id}`} className="label">Reference</label><input id={`ref${id}`} name="reference" maxLength={120} placeholder="UTR / receipt no." className="field" /></div>
      </div>
      <Msg s={s} />
      <div className="flex gap-2">
        <button disabled={p} className="btn btn-primary flex-1">{p ? "Saving…" : "Save payment"}</button>
        <button type="button" onClick={() => setOpen(false)} className="btn btn-soft">Close</button>
      </div>
    </form>
  );
}

export function RemoveDue({ id, label }: { id: number; label: string }) {
  return (
    <form action={removeDueAction} onSubmit={(e) => { if (!confirm(`Remove ${label}? Use this to waive a due or undo one raised by mistake.`)) e.preventDefault(); }}>
      <input type="hidden" name="id" value={id} />
      <button className="btn btn-soft min-h-10 px-3 text-xs text-brand">Remove</button>
    </form>
  );
}
