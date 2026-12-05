"use client";
import { useActionState, useState } from "react";
import { createLeadAction, type O2OState } from "@/app/actions/one-to-ones";

type Opt = { id: number; name: string };

export function LeadForm({ meetingId, matchId, other, members, defaults, industries }: {
  meetingId?: number; matchId?: number; other?: Opt; members: Opt[]; industries: string[];
  defaults: { title?: string; description?: string; nextAction?: string; followUpDate?: string };
}) {
  const [state, action, pending] = useActionState<O2OState, FormData>(createLeadAction, undefined);
  const [receiver, setReceiver] = useState<"me" | "other">("me");
  const fe = state?.fieldErrors ?? {};
  const err = (k: string) => fe[k] && <p className="mt-1 text-xs font-semibold text-brand">{fe[k]}</p>;
  const first = other?.name.split(" ")[0];
  return (
    <form action={action} autoComplete="off" className="space-y-3">
      {meetingId && <input type="hidden" name="meetingId" value={meetingId} />}
      {matchId && <input type="hidden" name="matchId" value={matchId} />}
      <datalist id="dl-ind">{industries.map((x) => <option key={x} value={x} />)}</datalist>
      <section className="card space-y-4 p-4">
        <fieldset>
          <legend className="label">Who gets this business?</legend>
          {other ? (
            <div className="grid grid-cols-2 gap-2">
              {(["me", "other"] as const).map((r) => (
                <label key={r} className="relative">
                  <input type="radio" name="receiver" value={r} checked={receiver === r} onChange={() => setReceiver(r)} className="peer sr-only" />
                  <span className="btn btn-soft h-auto w-full flex-col gap-0 py-2 peer-checked:bg-navy peer-checked:text-white peer-focus-visible:ring-2">
                    <span>{r === "me" ? "Me" : first}</span><span className="text-[11px] font-medium opacity-80">{r === "me" ? `${first} referred it` : "I referred it"}</span>
                  </span>
                </label>
              ))}
            </div>
          ) : (
            <>
              <input type="hidden" name="receiver" value={receiver} />
              <select aria-label="Referral between members" className="field" onChange={(e) => setReceiver(e.target.value ? "other" : "me")} name="otherId" defaultValue="">
                <option value="">Me (external referral or my own lead)</option>
                {members.map((m) => <option key={m.id} value={m.id}>Pass to {m.name}</option>)}
              </select>
            </>
          )}
        </fieldset>
        <div>
          <label htmlFor="title" className="label">Opportunity</label>
          <input id="title" name="title" required maxLength={140} defaultValue={defaults.title} className="field" placeholder="e.g. ERP for a pharma manufacturer" />
          {err("title")}
        </div>
        <div>
          <label htmlFor="customerName" className="label">Customer or company</label>
          <input id="customerName" name="customerName" required maxLength={160} className="field" placeholder="e.g. Sri Balaji Pharma Pvt Ltd" />
          {err("customerName")}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label htmlFor="contactPerson" className="label">Contact person</label><input id="contactPerson" name="contactPerson" maxLength={120} className="field" /></div>
          <div><label htmlFor="mobile" className="label">Their mobile</label><input id="mobile" name="mobile" inputMode="tel" maxLength={16} className="field" />{err("mobile")}</div>
        </div>
        <div><label htmlFor="email" className="label">Their email</label><input id="email" name="email" type="email" maxLength={160} className="field" />{err("email")}</div>
      </section>
      <section className="card space-y-4 p-4">
        <div className="grid grid-cols-2 gap-3">
          <div><label htmlFor="estimatedValue" className="label">Estimated value (₹)</label><input id="estimatedValue" name="estimatedValue" inputMode="numeric" className="field" placeholder="e.g. 250000" />{err("estimatedValue")}</div>
          <div><label htmlFor="probability" className="label">Chance (%)</label><input id="probability" name="probability" type="number" min={0} max={100} step={5} className="field" placeholder="e.g. 40" />{err("probability")}</div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label htmlFor="industry" className="label">Industry</label><input id="industry" name="industry" list="dl-ind" maxLength={80} className="field" /></div>
          <div><label htmlFor="expectedClosure" className="label">Expected closure</label><input id="expectedClosure" name="expectedClosure" type="date" className="field" /></div>
        </div>
        <div><label htmlFor="description" className="label">Details</label><textarea id="description" name="description" rows={3} maxLength={1200} defaultValue={defaults.description} className="field" placeholder="What they need, budget, timing" /></div>
        <div className="grid grid-cols-[1fr_auto] gap-3">
          <div><label htmlFor="nextAction" className="label">Next action</label><input id="nextAction" name="nextAction" maxLength={300} defaultValue={defaults.nextAction} className="field" placeholder="e.g. Intro call" /></div>
          <div><label htmlFor="followUpDate" className="label">Follow up</label><input id="followUpDate" name="followUpDate" type="date" defaultValue={defaults.followUpDate} className="field w-[9.5rem]" /></div>
        </div>
      </section>
      {state?.error && <p role="alert" className="rounded-xl bg-brand-soft p-3 text-sm font-semibold text-brand">{state.error}</p>}
      <button disabled={pending} className="btn btn-primary w-full">{pending ? "Creating…" : "Create opportunity"}</button>
    </form>
  );
}
