"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { saveMeetingAction, saveAttendanceAction, addVisitorAction, announceAction, saveStoryAction, type ChapterState } from "@/app/actions/chapter";

const Err = ({ s, k }: { s: ChapterState; k: string }) => (s?.fieldErrors?.[k] ? <p className="mt-1 text-xs font-semibold text-brand">{s.fieldErrors[k]}</p> : null);
const Msg = ({ s }: { s: ChapterState }) => (s?.error ? <p role="alert" className="rounded-xl bg-brand-soft p-3 text-sm font-semibold text-brand">{s.error}</p> : s?.ok ? <p role="status" className="rounded-xl bg-good-soft p-3 text-sm font-semibold text-good">{s.ok}</p> : null);

export function MeetingForm({ v }: { v: { id?: number; meetingDate?: string; theme?: string | null; agenda?: string | null; notes?: string | null } }) {
  const [s, action, pending] = useActionState<ChapterState, FormData>(saveMeetingAction, undefined);
  return (
    <form action={action} className="space-y-3">
      {v.id && <input type="hidden" name="id" value={v.id} />}
      <section className="card space-y-4 p-4">
        <div><label htmlFor="meetingDate" className="label">Meeting date</label><input id="meetingDate" name="meetingDate" type="date" required defaultValue={v.meetingDate} className="field" /><Err s={s} k="meetingDate" /></div>
        <div><label htmlFor="theme" className="label">Theme or education slot (optional)</label><input id="theme" name="theme" maxLength={160} defaultValue={v.theme ?? ""} className="field" placeholder="e.g. Feature presentation: Abdul Rahman" /></div>
        <div><label htmlFor="agenda" className="label">Agenda</label><textarea id="agenda" name="agenda" rows={6} maxLength={3000} defaultValue={v.agenda ?? "7:00 Open networking\n7:30 Welcome and 60-second presentations\n7:55 Feature presentation\n8:10 Referrals and testimonials\n8:25 Announcements and close"} className="field" /></div>
        <div><label htmlFor="notes" className="label">Notes (optional)</label><textarea id="notes" name="notes" rows={3} maxLength={3000} defaultValue={v.notes ?? ""} className="field" /></div>
      </section>
      <Msg s={s} />
      <button disabled={pending} className="btn btn-primary w-full">{pending ? "Saving…" : v.id ? "Save meeting" : "Create meeting"}</button>
    </form>
  );
}

const ST: [string, string][] = [["present", "P"], ["late", "L"], ["substitute", "S"], ["absent", "A"], ["medical", "M"]];
export function AttendanceForm({ meetingId, members, marks }: { meetingId: number; members: { id: number; name: string }[]; marks: Record<number, string> }) {
  const [s, action, pending] = useActionState<ChapterState, FormData>(saveAttendanceAction, undefined);
  const [state, setState] = useState<Record<number, string>>(marks);
  const counts = ST.map(([k]) => [k, Object.values(state).filter((x) => x === k).length] as const);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="meetingId" value={meetingId} />
      {members.map((m) => <input key={m.id} type="hidden" name={`att_${m.id}`} value={state[m.id] ?? ""} />)}
      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-mute">
        {counts.map(([k, n]) => <span key={k} className="chip bg-canvas capitalize text-ink">{k} {n}</span>)}
        <button type="button" onClick={() => setState(Object.fromEntries(members.map((m) => [m.id, state[m.id] || "present"])))} className="chip bg-navy text-white">Mark the rest present</button>
      </div>
      <ul className="divide-y divide-line rounded-xl border border-line">
        {members.map((m) => (
          <li key={m.id} className="flex items-center gap-2 px-2.5 py-1.5">
            <span className="min-w-0 flex-1 truncate text-sm">{m.name}</span>
            <span className="flex gap-0.5" role="radiogroup" aria-label={`Attendance for ${m.name}`}>
              {ST.map(([k, l]) => (
                <button type="button" key={k} role="radio" aria-checked={state[m.id] === k} aria-label={k} title={k}
                  onClick={() => setState((x) => ({ ...x, [m.id]: x[m.id] === k ? "" : k }))}
                  className={`h-8 w-8 rounded-lg text-xs font-bold ${state[m.id] === k ? (k === "absent" ? "bg-brand text-white" : k === "present" ? "bg-good text-white" : "bg-navy text-white") : "bg-canvas text-mute"}`}>{l}</button>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-[11px] text-mute">P present · L late · S substitute · A absent · M medical</p>
      <Msg s={s} />
      <button disabled={pending} className="btn btn-primary w-full">{pending ? "Saving…" : "Save attendance"}</button>
    </form>
  );
}

export function VisitorForm({ meetingId, members, lead }: { meetingId: number; members: { id: number; name: string }[]; lead: boolean }) {
  const [s, action, pending] = useActionState<ChapterState, FormData>(addVisitorAction, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (s?.ok) ref.current?.reset(); }, [s]);
  return (
    <form ref={ref} action={action} autoComplete="off" className="space-y-2">
      <input type="hidden" name="meetingId" value={meetingId} />
      <div className="grid grid-cols-2 gap-2">
        <input name="name" required maxLength={120} aria-label="Visitor name" className="field" placeholder="Visitor name" />
        <input name="business" maxLength={160} aria-label="Business" className="field" placeholder="Business" />
        <input name="mobile" inputMode="tel" maxLength={16} aria-label="Visitor mobile" className="field" placeholder="Mobile (optional)" />
        {lead ? (
          <select name="invitedBy" aria-label="Invited by" className="field" defaultValue=""><option value="">Invited by…</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
        ) : <span className="self-center text-xs text-mute">Invited by you</span>}
      </div>
      <Err s={s} k="mobile" />
      <Msg s={s} />
      <button disabled={pending} className="btn btn-soft w-full">{pending ? "Adding…" : "Add visitor"}</button>
    </form>
  );
}

export function AnnouncementForm() {
  const [s, action, pending] = useActionState<ChapterState, FormData>(announceAction, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (s?.ok) ref.current?.reset(); }, [s]);
  return (
    <form ref={ref} action={action} className="card space-y-3 p-4">
      <h2 className="font-display text-[15px] font-bold">New announcement</h2>
      <div><input name="title" required maxLength={140} aria-label="Title" className="field" placeholder="Title" /><Err s={s} k="title" /></div>
      <textarea name="body" rows={3} maxLength={2000} aria-label="Message" className="field" placeholder="Message" />
      <div className="grid grid-cols-2 gap-2 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" name="pinned" className="h-5 w-5 accent-[#C8102E]" />Pin on Home</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="notifyAll" defaultChecked className="h-5 w-5 accent-[#C8102E]" />Notify everyone</label>
      </div>
      <div><label htmlFor="expiresOn" className="label">Show until (optional)</label><input id="expiresOn" name="expiresOn" type="date" className="field" /></div>
      <Msg s={s} />
      <button disabled={pending} className="btn btn-primary w-full">{pending ? "Posting…" : "Post"}</button>
    </form>
  );
}

function Pick({ name, label, def, members, me, s }: { name: string; label: string; def?: number | null; members: { id: number; name: string }[]; me: number | null; s: ChapterState }) {
  return (
    <div><label htmlFor={name} className="label">{label}</label>
      <select id={name} name={name} required defaultValue={def ?? ""} className="field"><option value="" disabled>Choose</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}{m.id === me ? " (you)" : ""}</option>)}</select>
      <Err s={s} k={name} /></div>
  );
}

export function StoryForm({ members, me, v, today }: { members: { id: number; name: string }[]; me: number | null; today: string; v: { leadId?: number; title?: string; referringMemberId?: number | null; receivingMemberId?: number; customer?: string; businessValue?: number | null; storyDate?: string | null; description?: string | null } }) {
  const [s, action, pending] = useActionState<ChapterState, FormData>(saveStoryAction, undefined);
  return (
    <form action={action} className="space-y-3">
      {v.leadId && <input type="hidden" name="leadId" value={v.leadId} />}
      <section className="card space-y-4 p-4">
        <div><label htmlFor="title" className="label">Headline</label><input id="title" name="title" required maxLength={140} defaultValue={v.title} className="field" placeholder="e.g. A ₹3 lakh trademark win from a 1-2-1" /><Err s={s} k="title" /></div>
        <Pick name="referringMemberId" label="Referral given by" def={v.referringMemberId} members={members} me={me} s={s} />
        <Pick name="receivingMemberId" label="Business received by" def={v.receivingMemberId} members={members} me={me} s={s} />
        <div><label htmlFor="customer" className="label">Customer</label><input id="customer" name="customer" required maxLength={160} defaultValue={v.customer} className="field" /><Err s={s} k="customer" /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label htmlFor="businessValue" className="label">Business value (₹)</label><input id="businessValue" name="businessValue" inputMode="numeric" defaultValue={v.businessValue ?? ""} className="field" /><Err s={s} k="businessValue" /></div>
          <div><label htmlFor="storyDate" className="label">Date</label><input id="storyDate" name="storyDate" type="date" required max={today} defaultValue={v.storyDate ?? today} className="field" /><Err s={s} k="storyDate" /></div>
        </div>
        <div><label htmlFor="description" className="label">The story</label><textarea id="description" name="description" rows={4} maxLength={2000} defaultValue={v.description ?? ""} className="field" placeholder="How the referral came about and what it meant" /></div>
      </section>
      <Msg s={s} />
      <button disabled={pending} className="btn btn-primary w-full">{pending ? "Sharing…" : "Share success story"}</button>
    </form>
  );
}
