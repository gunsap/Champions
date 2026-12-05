"use client";
import { useActionState } from "react";
import { updateLeadAction, type LeadState } from "@/app/actions/leads";

type V = { id: number; title: string; customerName: string; contactPerson: string | null; mobile: string | null; email: string | null; industry: string | null; category: string | null; description: string | null; remarks: string | null; estimatedValue: number | null; probability: number | null; expectedClosure: string | null };

function Field({ k, label, type = "text", v, fe, ...rest }: { k: keyof V; label: string; type?: string; v: V; fe: Record<string, string> } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div><label htmlFor={k} className="label">{label}</label><input id={k} name={k} type={type} defaultValue={(v[k] as string | number | null) ?? ""} className="field" {...rest} />
      {fe[k] && <p className="mt-1 text-xs font-semibold text-brand">{fe[k]}</p>}</div>
  );
}

export function EditLeadForm({ v }: { v: V }) {
  const [state, action, pending] = useActionState<LeadState, FormData>(updateLeadAction, undefined);
  const fe = state?.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={v.id} />
      <section className="card space-y-4 p-4">
        <Field v={v} fe={fe} k="title" label="Opportunity" required maxLength={140} />
        <Field v={v} fe={fe} k="customerName" label="Customer or company" required maxLength={160} />
        <div className="grid grid-cols-2 gap-3"><Field v={v} fe={fe} k="contactPerson" label="Contact person" maxLength={120} /><Field v={v} fe={fe} k="mobile" label="Mobile" inputMode="tel" maxLength={16} /></div>
        <Field v={v} fe={fe} k="email" label="Email" type="email" maxLength={160} />
        <div className="grid grid-cols-2 gap-3"><Field v={v} fe={fe} k="industry" label="Industry" maxLength={80} /><Field v={v} fe={fe} k="category" label="Business category" maxLength={120} /></div>
      </section>
      <section className="card space-y-4 p-4">
        <div className="grid grid-cols-2 gap-3"><Field v={v} fe={fe} k="estimatedValue" label="Estimated value (₹)" inputMode="numeric" /><Field v={v} fe={fe} k="probability" label="Chance (%)" type="number" min={0} max={100} step={5} /></div>
        <Field v={v} fe={fe} k="expectedClosure" label="Expected closure" type="date" />
        <div><label htmlFor="description" className="label">Details</label><textarea id="description" name="description" rows={3} maxLength={1200} defaultValue={v.description ?? ""} className="field" /></div>
        <div><label htmlFor="remarks" className="label">Remarks</label><textarea id="remarks" name="remarks" rows={2} maxLength={800} defaultValue={v.remarks ?? ""} className="field" /></div>
      </section>
      {state?.error && <p role="alert" className="rounded-xl bg-brand-soft p-3 text-sm font-semibold text-brand">{state.error}</p>}
      <button disabled={pending} className="btn btn-primary w-full">{pending ? "Saving…" : "Save changes"}</button>
    </form>
  );
}
