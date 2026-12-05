"use client";
import { startTransition, useActionState, useState } from "react";
import { ClashDialog } from "@/components/clash-dialog";
import { requestMeetingAction, type O2OState } from "@/app/actions/one-to-ones";

type Opt = { id: number; name: string; category: string | null };

export function RequestForm({ members, withId, matchId, defaultDate, today, quick, agenda }: {
  members: Opt[]; withId?: number; matchId?: number; defaultDate: string; today: string; quick: { label: string; date: string; time: string }[]; agenda?: string;
}) {
  const [state, action, pending] = useActionState<O2OState, FormData>(requestMeetingAction, undefined);
  const [mode, setMode] = useState<"physical" | "online">("physical");
  const [date, setDate] = useState(defaultDate);
  const [time, setTime] = useState("10:00");
  const [dismissed, setDismissed] = useState<O2OState>(undefined);
  const fe = state?.fieldErrors ?? {};
  const err = (k: string) => fe[k] && <p className="mt-1 text-xs font-semibold text-brand">{fe[k]}</p>;
  return (
    <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }} autoComplete="off" className="space-y-3">
      {state?.clash && dismissed !== state && (
        <ClashDialog clash={state.clash} onClose={() => setDismissed(state)} onPick={(d, t) => { setDate(d); setTime(t); setDismissed(state); }} />
      )}
      {matchId && <input type="hidden" name="matchId" value={matchId} />}
      <section className="card space-y-4 p-4">
        <div>
          <label htmlFor="withId" className="label">Meet with</label>
          <select id="withId" name="withId" defaultValue={withId ?? ""} required className="field">
            <option value="" disabled>Choose a member</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.name}{m.category ? ` · ${m.category}` : ""}</option>)}
          </select>
          {err("withId")}
        </div>
        <div>
          <span className="label">When</span>
          <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
            {quick.map((q) => {
              const on = q.date === date && q.time === time;
              return <button type="button" key={q.label} onClick={() => { setDate(q.date); setTime(q.time); }}
                className={`chip flex-none ${on ? "bg-navy text-white" : "border border-line bg-white text-ink"}`}>{q.label}</button>;
            })}
          </div>
          <div className="grid grid-cols-[1fr_auto_auto] gap-2">
            <input aria-label="Date" type="date" name="date" value={date} onChange={(e) => setDate(e.target.value)} min={today} required className="field" />
            <input aria-label="Time" type="time" name="time" value={time} onChange={(e) => setTime(e.target.value)} step={900} required className="field w-[7.5rem]" />
            <select aria-label="Duration" name="durationMin" defaultValue="45" className="field w-[5.5rem]">
              {[30, 45, 60, 90].map((m) => <option key={m} value={m}>{m}m</option>)}
            </select>
          </div>
          {err("date")}
          <p className="mt-1 text-xs text-mute">India time.</p>
        </div>
        <fieldset>
          <legend className="label">How</legend>
          <div className="grid grid-cols-2 gap-2">
            {(["physical", "online"] as const).map((m) => (
              <label key={m} className="relative">
                <input type="radio" name="mode" value={m} checked={mode === m} onChange={() => setMode(m)} className="peer sr-only" />
                <span className="btn btn-soft w-full peer-checked:bg-navy peer-checked:text-white peer-focus-visible:ring-2">{m === "physical" ? "In person" : "Online"}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {mode === "physical" ? (
          <div>
            <label htmlFor="location" className="label">Where</label>
            <input id="location" name="location" maxLength={200} className="field" placeholder="e.g. Their office, Anna Nagar" />
            {err("location")}
          </div>
        ) : (
          <div>
            <label htmlFor="meetingLink" className="label">Meeting link (optional)</label>
            <input id="meetingLink" name="meetingLink" type="url" maxLength={300} className="field" placeholder="https://meet.google.com/…" />
            {err("meetingLink")}
          </div>
        )}
      </section>
      <section className="card space-y-4 p-4">
        <div>
          <label htmlFor="agenda" className="label">Agenda</label>
          <textarea id="agenda" name="agenda" rows={3} maxLength={600} defaultValue={agenda} className="field" placeholder="What you'd like to understand about each other's business" />
        </div>
        <div>
          <label htmlFor="expectedOpportunity" className="label">Opportunity you expect (optional)</label>
          <input id="expectedOpportunity" name="expectedOpportunity" maxLength={400} className="field" placeholder="e.g. Introductions to pharma buyers" />
        </div>
      </section>
      {state?.error && <p role="alert" className="rounded-xl bg-brand-soft p-3 text-sm font-semibold text-brand">{state.error}</p>}
      <button disabled={pending} className="btn btn-primary w-full">{pending ? "Sending…" : "Send request"}</button>
    </form>
  );
}
