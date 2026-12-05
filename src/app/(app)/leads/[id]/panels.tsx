"use client";
import { useActionState, useState, useRef, useEffect } from "react";
import { closeLeadAction, addActivityAction, addFollowUpAction, type LeadState } from "@/app/actions/leads";
import { Icon, type IconName } from "@/components/icons";

export function ClosePanel({ id, estimate, today }: { id: number; estimate: number | null; today: string }) {
  const [state, action, pending] = useActionState<LeadState, FormData>(closeLeadAction, undefined);
  const [outcome, setOutcome] = useState<"won" | "lost" | null>(null);
  const fe = state?.fieldErrors ?? {};
  if (state?.ok) return <p className="rounded-xl bg-good-soft p-3 text-sm font-semibold text-good">{state.ok}</p>;
  if (!outcome) return (
    <div className="grid grid-cols-2 gap-2">
      <button type="button" onClick={() => setOutcome("won")} className="btn bg-good text-white"><Icon name="check" size={16} />Mark won</button>
      <button type="button" onClick={() => setOutcome("lost")} className="btn btn-soft text-brand"><Icon name="x" size={16} />Mark lost</button>
    </div>
  );
  return (
    <form action={action} className={`space-y-3 rounded-xl p-3 ${outcome === "won" ? "bg-good-soft" : "bg-canvas"}`}>
      <input type="hidden" name="id" value={id} /><input type="hidden" name="outcome" value={outcome} />
      <p className="font-display font-bold">{outcome === "won" ? "Close as won" : "Close as lost"}</p>
      <div className="grid grid-cols-2 gap-2">
        <div><label htmlFor="closedAt" className="label">Closure date</label><input id="closedAt" name="closedAt" type="date" max={today} defaultValue={today} required className="field" />{fe.closedAt && <p className="mt-1 text-xs font-semibold text-brand">{fe.closedAt}</p>}</div>
        {outcome === "won" && <div><label htmlFor="actualValue" className="label">Value won (₹)</label><input id="actualValue" name="actualValue" inputMode="numeric" defaultValue={estimate ?? ""} required className="field" />{fe.actualValue && <p className="mt-1 text-xs font-semibold text-brand">{fe.actualValue}</p>}</div>}
      </div>
      <div><label htmlFor="closeReason" className="label">{outcome === "won" ? "Why it was won" : "Why it was lost"}</label>
        <input id="closeReason" name="closeReason" required maxLength={400} className="field" placeholder={outcome === "won" ? "e.g. Strong referral, best price" : "e.g. Budget moved to next year"} />{fe.closeReason && <p className="mt-1 text-xs font-semibold text-brand">{fe.closeReason}</p>}</div>
      <div><label htmlFor="remarks" className="label">Remarks (optional)</label><input id="remarks" name="remarks" maxLength={800} className="field" /></div>
      {state?.error && <p role="alert" className="text-sm font-semibold text-brand">{state.error}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setOutcome(null)} className="btn btn-soft bg-white">Back</button>
        <button disabled={pending} className={`btn ${outcome === "won" ? "bg-good text-white" : "btn-primary"}`}>{pending ? "Saving…" : "Confirm"}</button>
      </div>
    </form>
  );
}

const KINDS: [string, string, IconName][] = [["note", "Note", "edit"], ["call", "Call", "phone"], ["meeting", "Meeting", "users"], ["whatsapp", "WhatsApp", "whatsapp"], ["email", "Email", "mail"]];

export function ActivityComposer({ id, closed }: { id: number; closed: boolean }) {
  const [state, action, pending] = useActionState<LeadState, FormData>(addActivityAction, undefined);
  const [kind, setKind] = useState("note");
  const [fu, setFu] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) { form.current?.reset(); setFu(false); } }, [state]);
  return (
    <form ref={form} action={action} autoComplete="off" className="card space-y-2 p-3">
      <input type="hidden" name="id" value={id} /><input type="hidden" name="kind" value={kind} />
      <div className="flex gap-1 overflow-x-auto" role="radiogroup" aria-label="Activity type">
        {KINDS.map(([k, l, ic]) => (
          <button type="button" key={k} role="radio" aria-checked={kind === k} onClick={() => setKind(k)}
            className={`chip flex-none gap-1 py-1.5 ${kind === k ? "bg-navy text-white" : "bg-canvas text-ink"}`}><Icon name={ic} size={13} />{l}</button>
        ))}
      </div>
      <textarea name="body" rows={2} required maxLength={1500} aria-label="What happened" className="field" placeholder={kind === "call" ? "Spoke to the customer about…" : kind === "meeting" ? "Met at their office, discussed…" : "Add a note"} />
      {!closed && (fu ? (
        <div className="grid grid-cols-[auto_1fr] gap-2">
          <input type="date" name="followUpDate" required aria-label="Follow-up date" className="field w-[9.5rem]" />
          <input name="followUpAction" maxLength={200} aria-label="Follow-up action" className="field" placeholder="Next step" />
        </div>
      ) : <button type="button" onClick={() => setFu(true)} className="text-xs font-bold text-navy">+ Plan a follow-up</button>)}
      {state?.error && <p role="alert" className="text-xs font-semibold text-brand">{state.error}</p>}
      <button disabled={pending} className="btn btn-navy w-full">{pending ? "Adding…" : "Add to timeline"}</button>
    </form>
  );
}

export function FollowUpAdd({ id, today }: { id: number; today: string }) {
  const [state, action, pending] = useActionState<LeadState, FormData>(addFollowUpAction, undefined);
  const [open, setOpen] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) { form.current?.reset(); setOpen(false); } }, [state]);
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="text-sm font-bold text-brand">+ Add</button>;
  return (
    <form ref={form} action={action} className="mt-2 w-full space-y-2">
      <input type="hidden" name="id" value={id} />
      <div className="grid grid-cols-[auto_1fr] gap-2">
        <input type="date" name="dueDate" min={today} defaultValue={today} required aria-label="Due date" className="field w-[9.5rem]" />
        <input name="action" required maxLength={200} aria-label="Action" className="field" placeholder="e.g. Send proposal" />
      </div>
      {state?.error && <p role="alert" className="text-xs font-semibold text-brand">{state.error}</p>}
      <div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => setOpen(false)} className="btn btn-soft">Cancel</button><button disabled={pending} className="btn btn-primary">Add follow-up</button></div>
    </form>
  );
}
