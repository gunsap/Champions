"use client";
import { useActionState, useState } from "react";
import { saveOutcomeAction, type O2OState } from "@/app/actions/one-to-ones";
import { Icon, type IconName } from "@/components/icons";

type V = { understanding?: boolean; referralIdentified?: boolean; introPromised?: boolean; introCompleted?: boolean; opportunityIdentified?: boolean; followUpRequired?: boolean; noOpportunity?: boolean; rating?: number | null; notes?: string | null; nextAction?: string | null; nextFollowUp?: string | null };

const FLAGS: [keyof V, string, IconName][] = [
  ["understanding", "Understood each other's business", "users"],
  ["referralIdentified", "Potential referral identified", "spark"],
  ["introPromised", "Introduction promised", "hand"],
  ["introCompleted", "Introduction completed", "check"],
  ["opportunityIdentified", "Business opportunity identified", "brief"],
  ["followUpRequired", "Follow-up required", "cal"],
  ["noOpportunity", "No immediate opportunity", "x"],
];

export function OutcomeForm({ id, v, otherName }: { id: number; v: V; otherName: string }) {
  const [state, action, pending] = useActionState<O2OState, FormData>(saveOutcomeAction, undefined);
  const [on, setOn] = useState<Record<string, boolean>>(Object.fromEntries(FLAGS.map(([k]) => [k, !!v[k]])));
  const [rating, setRating] = useState(v.rating ?? 0);
  const fe = state?.fieldErrors ?? {};
  const toggle = (k: string) => setOn((s) => {
    const n = { ...s, [k]: !s[k] };
    if (k === "noOpportunity" && n.noOpportunity) n.opportunityIdentified = false;
    if (k === "opportunityIdentified" && n.opportunityIdentified) n.noOpportunity = false;
    return n;
  });
  return (
    <form action={action} autoComplete="off" className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <section className="card p-2">
        <p className="px-2 pb-1 pt-1 text-xs font-semibold text-mute">Tap all that apply</p>
        <ul className="grid grid-cols-1 gap-1">
          {FLAGS.map(([k, l, e]) => (
            <li key={k}>
              <label className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-3 ${on[k] ? "bg-navy text-white" : "bg-white"}`}>
                <input type="checkbox" name={k} checked={on[k]} onChange={() => toggle(k)} className="sr-only" />
                <Icon name={e} size={19} /><span className="flex-1 text-[15px] font-semibold">{l}</span>
                <span aria-hidden="true" className={`flex h-6 w-6 items-center justify-center rounded-md border ${on[k] ? "border-white bg-white text-navy" : "border-line"}`}>{on[k] ? "✓" : ""}</span>
              </label>
            </li>
          ))}
        </ul>
      </section>
      <section className="card space-y-4 p-4">
        <fieldset>
          <legend className="label">How useful was it?</legend>
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button type="button" key={n} onClick={() => setRating(n === rating ? 0 : n)} aria-label={`${n} of 5`} aria-pressed={n <= rating}
                className={`h-11 flex-1 rounded-xl text-xl ${n <= rating ? "bg-warn-soft text-warn" : "bg-canvas text-line"}`}>★</button>
            ))}
          </div>
          <input type="hidden" name="rating" value={rating || ""} />
        </fieldset>
        <div>
          <label htmlFor="notes" className="label">What you learned</label>
          <textarea id="notes" name="notes" rows={3} maxLength={1500} defaultValue={v.notes ?? ""} className="field" placeholder={`${otherName}'s ideal customers, who they want to meet…`} />
        </div>
        <div>
          <label htmlFor="nextAction" className="label">Next action</label>
          <input id="nextAction" name="nextAction" maxLength={300} defaultValue={v.nextAction ?? ""} className="field" placeholder="e.g. Introduce to Ravi at Apollo by Friday" />
        </div>
        <div>
          <label htmlFor="nextFollowUp" className="label">Follow-up date{on.followUpRequired ? "" : " (optional)"}</label>
          <input id="nextFollowUp" name="nextFollowUp" type="date" defaultValue={v.nextFollowUp ?? ""} required={on.followUpRequired} className="field" />
          {fe.nextFollowUp && <p className="mt-1 text-xs font-semibold text-brand">{fe.nextFollowUp}</p>}
        </div>
      </section>
      {state?.error && <p role="alert" className="rounded-xl bg-brand-soft p-3 text-sm font-semibold text-brand">{state.error}</p>}
      <button disabled={pending} className="btn btn-primary w-full">{pending ? "Saving…" : on.opportunityIdentified ? "Save and create opportunity" : "Save outcome"}</button>
    </form>
  );
}
