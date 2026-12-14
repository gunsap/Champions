import Link from "@/components/link";
import { notFound } from "next/navigation";
import { and, eq, isNull, like } from "drizzle-orm";
import { requireUser, isLeadership } from "@/lib/auth";
import { db, schema } from "@/db";
import { getMeeting, outcomesFor, findClashes } from "@/lib/one-to-ones";
import { ClashNotice } from "@/components/clash-dialog";
import { leadsForMeeting, leadCode, STAGE_LABEL } from "@/lib/leads";
import { formatMobile } from "@/lib/members";
import { fmtWhen, fmtTime, toIstParts, inr } from "@/lib/time";
import { acceptMeetingAction, declineMeetingAction, cancelMeetingAction, completeMeetingAction } from "@/app/actions/one-to-ones";
import { Avatar } from "@/components/avatar";
import { Icon } from "@/components/icons";
import { MeetingChip } from "@/components/meeting-card";
import { fmtDate } from "@/components/item-card";
import { ProposeTime } from "./propose";

const FLAGS: [keyof Awaited<ReturnType<typeof outcomesFor>>[number], string][] = [
  ["understanding", "Understood each other's business"], ["referralIdentified", "Potential referral identified"],
  ["introPromised", "Introduction promised"], ["introCompleted", "Introduction completed"],
  ["opportunityIdentified", "Business opportunity identified"], ["followUpRequired", "Follow-up required"], ["noOpportunity", "No immediate opportunity"],
];

export default async function MeetingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ existing?: string; saved?: string; clash?: string; err?: string }> }) {
  const user = await requireUser();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const m = await getMeeting(id);
  if (!m) notFound();
  const me = user.memberId;
  const party = me === m.requester.id || me === m.invitee.id;
  if (!party && !isLeadership(user)) notFound();
  const sp = await searchParams;
  if (me) await db.update(schema.notifications).set({ readAt: new Date() })
    .where(and(eq(schema.notifications.memberId, me), like(schema.notifications.link, `/one-to-one/${id}%`), isNull(schema.notifications.readAt)));

  const other = me === m.requester.id ? m.invitee : m.requester;
  const [outcomes, leads] = await Promise.all([outcomesFor(id), leadsForMeeting(id)]);
  const myOutcome = outcomes.find((o) => o.memberId === me);
  const otherOutcome = outcomes.find((o) => o.memberId !== me);
  const now = Date.now();
  const clashes = sp.clash && party ? await findClashes([m.requester.id, m.invitee.id], m.startsAt, m.durationMin, id, ["confirmed"]) : [];
  const clash = clashes.length ? {
    title: `${fmtWhen(m.startsAt)} is already booked`,
    lines: [...new Set(clashes.map((c) => `${c.memberId === me ? "You have" : `${c.memberName.split(" ")[0]} has`} a confirmed one-to-one with ${c.withName} at ${fmtTime(c.startsAt)}`)), "Tap Suggest another time to send a different time"],
    slots: [],
  } : null;
  const s = m.status;
  const mayAnswer = party && ((s === "requested" && m.invitee.id === me) || (s === "proposed" && m.proposedById !== me));
  const waitingOnThem = party && ((s === "requested" && m.requester.id === me) || (s === "proposed" && m.proposedById === me));
  const started = m.startsAt.getTime() <= now + 30 * 60000;
  const open = ["requested", "proposed", "confirmed"].includes(s);
  const parts = toIstParts(m.startsAt);
  const today = toIstParts(new Date()).date;
  const whoProposed = m.proposedById === m.requester.id ? m.requester.name : m.invitee.name;

  return (
    <div className="space-y-3">
      <Link href="/one-to-one" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />One-to-One</Link>
      {clash && <ClashNotice clash={clash} href={`/one-to-one/${id}`} />}
      {sp.existing && <p className="rounded-xl bg-warn-soft p-3 text-sm text-warn">You already have an open one-to-one with {other.name}. Here it is.</p>}
      {sp.err && <p className="rounded-xl bg-warn-soft p-3 text-sm text-warn">{sp.err === "late" ? "This time passed more than a day ago, so it can't be accepted. Suggest a new time instead." : "This invitation has already been answered or changed. Here is where it stands now."}</p>}
      {sp.saved && <p className="rounded-xl bg-good-soft p-3 text-sm font-semibold text-good">Outcome saved.</p>}

      <section className="card overflow-hidden">
        <div className="bg-navy p-4 text-white">
          <div className="flex items-center justify-between"><span className="text-xs text-white/70">One-to-one</span><MeetingChip status={s} /></div>
          <p className="mt-1 font-display text-xl font-extrabold">{fmtWhen(m.startsAt)}</p>
          <p className="text-sm text-white/80">{m.durationMin} min · {m.mode === "online" ? "Online" : m.location ?? "In person"}</p>
          {m.mode === "online" && m.meetingLink && s === "confirmed" && <a href={m.meetingLink} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm font-bold text-white underline"><Icon name="link" size={15} />Join link</a>}
        </div>
        <div className="divide-y divide-line">
          {[m.requester, m.invitee].map((p) => (
            <Link key={p.id} href={`/members/${p.id}`} className="flex items-center gap-3 p-3.5">
              <Avatar memberId={p.id} name={p.name} hasPhoto={!!p.photoAt} version={p.photoAt?.getTime()} size={44} />
              <span className="min-w-0 flex-1"><span className="block font-bold">{p.name}{p.id === me && " (you)"}</span><span className="block truncate text-xs text-mute">{[p.category, p.company].filter(Boolean).join(" · ")}</span></span>
              <span className="text-[11px] text-mute">{p.id === m.requester.id ? "Requested" : "Invited"}</span>
            </Link>
          ))}
        </div>
      </section>

      {s === "proposed" && <p className="rounded-xl bg-warn-soft p-3 text-sm text-warn"><b>{whoProposed}</b> suggested this new time{m.proposalNote ? `: “${m.proposalNote}”` : "."}</p>}
      {(s === "cancelled" || s === "declined") && <p className="rounded-xl bg-canvas p-3 text-sm text-mute">{s === "declined" ? "Declined." : `Cancelled${m.cancelledById ? ` by ${m.cancelledById === m.requester.id ? m.requester.name : m.invitee.name}` : ""}.`}{m.cancelReason ? ` “${m.cancelReason}”` : ""}</p>}

      {(m.agenda || m.expectedOpportunity) && (
        <section className="card space-y-2 p-4 text-sm">
          {m.agenda && <div><div className="text-xs font-semibold text-mute">Agenda</div><p className="whitespace-pre-line">{m.agenda}</p></div>}
          {m.expectedOpportunity && <div><div className="text-xs font-semibold text-mute">Expected opportunity</div><p>{m.expectedOpportunity}</p></div>}
          {m.matchId && <Link href={`/matches/${m.matchId}`} className="inline-flex items-center gap-1 font-bold text-navy"><Icon name="match" size={15} />From a Smart Match</Link>}
        </section>
      )}

      {party && open && (
        <section className="card space-y-2 p-4">
          {mayAnswer && (
            m.startsAt.getTime() < now - 24 * 3600000
              ? <p className="text-sm text-warn">This time has passed. Suggest a new one.</p>
              : <>
                  {m.startsAt.getTime() < now && <p className="text-sm text-warn">This time has already started. Accept if you met or are meeting now, or suggest another time.</p>}
                  <div className="grid grid-cols-2 gap-2">
                    <form action={declineMeetingAction}><input type="hidden" name="id" value={id} /><button className="btn btn-soft w-full">Decline</button></form>
                    <form action={acceptMeetingAction}><input type="hidden" name="id" value={id} /><button className="btn btn-primary w-full"><Icon name="check" size={16} />Accept</button></form>
                  </div>
                </>
          )}
          {waitingOnThem && <p className="text-sm text-mute">Waiting for {other.name.split(" ")[0]} to reply.</p>}
          {s === "confirmed" && (
            <div className="grid grid-cols-2 gap-2">
              <a href={`/api/ics/${id}`} className="btn btn-soft"><Icon name="cal" size={16} />Add to calendar</a>
              {other.mobile ? <a href={`https://wa.me/91${other.mobile}`} target="_blank" rel="noopener noreferrer" className="btn btn-soft"><Icon name="whatsapp" size={16} />{formatMobile(other.mobile)}</a> : <span />}
            </div>
          )}
          {s === "confirmed" && started && (
            <form action={completeMeetingAction}><input type="hidden" name="id" value={id} /><button className="btn btn-navy w-full"><Icon name="check" size={16} />We met: record the outcome</button></form>
          )}
          <div className="flex flex-wrap gap-2">
            <ProposeTime id={id} date={parts.date} time={parts.time} today={today} label={mayAnswer ? "Suggest another time" : s === "confirmed" ? "Reschedule" : "Change time"} />
            <details className="flex-1 [&[open]]:w-full [&[open]]:flex-none">
              <summary className="btn btn-soft w-full cursor-pointer list-none text-brand">{waitingOnThem && s === "requested" ? "Withdraw" : "Cancel meeting"}</summary>
              <form action={cancelMeetingAction} className="mt-2 space-y-2">
                <input type="hidden" name="id" value={id} />
                <input name="reason" maxLength={300} className="field" placeholder="Reason (optional)" aria-label="Reason" />
                <button className="btn btn-primary w-full">Confirm cancel</button>
              </form>
            </details>
          </div>
        </section>
      )}

      {s === "completed" && (
        <section className="space-y-2">
          <div className="flex items-center justify-between pt-1">
            <h2 className="font-display text-[17px] font-extrabold">Outcome</h2>
            {party && <Link href={`/one-to-one/${id}/outcome`} className="text-sm font-bold text-brand">{myOutcome ? "Edit mine" : "Record mine"}</Link>}
          </div>
          {party && !myOutcome && (
            <Link href={`/one-to-one/${id}/outcome`} className="card flex items-center gap-3 border-brand/30 bg-brand-soft p-4">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand text-white"><Icon name="edit" size={18} /></span>
              <span className="flex-1 text-sm"><b className="block">Record your outcome</b>Takes under a minute. {other.name.split(" ")[0]} records theirs separately.</span>
            </Link>
          )}
          {[{ o: myOutcome, who: "You" }, { o: otherOutcome, who: other.name.split(" ")[0] }, ...(!party ? outcomes.map((o) => ({ o, who: o.memberId === m.requester.id ? m.requester.name : m.invitee.name })) : [])]
            .filter((x) => x.o).filter((x, i, arr) => arr.findIndex((y) => y.o!.id === x.o!.id) === i).map(({ o, who }) => (
              <article key={o!.id} className="card p-4 text-sm">
                <div className="flex items-center justify-between"><b>{who}</b>{o!.rating && <span className="text-warn" aria-label={`${o!.rating} of 5`}>{"★".repeat(o!.rating)}<span className="text-line">{"★".repeat(5 - o!.rating)}</span></span>}</div>
                <ul className="mt-2 flex flex-wrap gap-1.5">{FLAGS.filter(([k]) => o![k]).map(([k, l]) => <li key={k} className={`chip ${k === "opportunityIdentified" ? "bg-good-soft text-good" : k === "noOpportunity" ? "bg-canvas text-mute" : "bg-[#EAF0FB] text-navy"}`}>{l}</li>)}</ul>
                {o!.notes && <p className="mt-2 whitespace-pre-line">{o!.notes}</p>}
                {o!.nextAction && <p className="mt-2"><span className="font-semibold">Next:</span> {o!.nextAction}{o!.nextFollowUp && <span className="text-mute"> · by {fmtDate(o!.nextFollowUp)}</span>}</p>}
              </article>
            ))}
          {party && !otherOutcome && myOutcome && <p className="text-center text-xs text-mute">{other.name.split(" ")[0]} hasn&apos;t recorded theirs yet.</p>}
        </section>
      )}

      {(s === "completed" || leads.length > 0) && (
        <section className="space-y-2">
          <div className="flex items-center justify-between pt-1">
            <h2 className="font-display text-[17px] font-extrabold">Opportunities</h2>
            {party && <Link href={`/leads/new?meeting=${id}`} className="text-sm font-bold text-brand">+ Create</Link>}
          </div>
          {leads.length === 0 ? <p className="card p-4 text-sm text-mute">None yet. If you found business for each other, create an opportunity so it&apos;s tracked to a customer.</p>
            : leads.map(({ lead: l, owner }) => (
              <Link key={l.id} href={`/leads/${l.id}`} className="card flex items-center gap-3 p-3.5">
                <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-good-soft text-good"><Icon name="brief" size={18} /></span>
                <span className="min-w-0 flex-1"><span className="block truncate font-bold">{l.title}</span>
                  <span className="block truncate text-xs text-mute">{leadCode(l.id)} · {l.customerName} · for {owner.name}{l.estimatedValue ? ` · ${inr(l.estimatedValue)}` : ""}</span></span>
                <span className="chip bg-canvas text-mute">{STAGE_LABEL[l.stage]}</span>
              </Link>
            ))}
        </section>
      )}
    </div>
  );
}
