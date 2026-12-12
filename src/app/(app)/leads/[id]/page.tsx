import Link from "@/components/link";
import { notFound } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/db";
import { getLead, canSeeLead, canEditLead, activitiesFor, followUpsFor, leadCode, STAGE_LABEL, STAGE_SHORT, SOURCE_LABEL, OPEN_STAGES, stageIndex } from "@/lib/leads";
import { moveStageAction, completeFollowUpAction } from "@/app/actions/leads";
import { formatMobile } from "@/lib/members";
import { inr, istDay, TZ } from "@/lib/time";
import { Avatar } from "@/components/avatar";
import { Icon, type IconName } from "@/components/icons";
import { fmtDate } from "@/components/item-card";
import { ClosePanel, ActivityComposer, FollowUpAdd } from "./panels";

const ACT_ICON: Record<string, IconName> = { created: "spark", note: "edit", call: "phone", meeting: "users", email: "mail", whatsapp: "whatsapp", stage: "chev", follow_up_done: "check", edited: "edit" };

function when(d: Date) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(d);
}

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const id = Number((await params).id);
  const row = Number.isInteger(id) ? await getLead(id) : null;
  if (!row || !canSeeLead(user, row.lead)) notFound();
  const { lead: l, owner, referrer } = row;
  if (user.memberId) await db.update(schema.notifications).set({ readAt: new Date() })
    .where(and(eq(schema.notifications.memberId, user.memberId), eq(schema.notifications.link, `/leads/${id}`), isNull(schema.notifications.readAt)));
  const edit = canEditLead(user, l);
  const [acts, fus] = await Promise.all([activitiesFor(id), followUpsFor(id)]);
  const closed = l.stage === "won" || l.stage === "lost";
  const today = istDay(new Date());
  const at = stageIndex(l.stage);
  const facts: [string, React.ReactNode][] = [
    ["Contact person", l.contactPerson], ["Mobile", l.mobile ? <a href={`tel:+91${l.mobile}`} className="font-semibold text-navy">{formatMobile(l.mobile)}</a> : null],
    ["Email", l.email ? <a href={`mailto:${l.email}`} className="font-semibold text-navy">{l.email}</a> : null], ["Industry", l.industry],
    ["Estimated value", l.estimatedValue != null ? inr(l.estimatedValue) : null], ["Chance", l.probability != null ? `${l.probability}%` : null],
    ["Expected closure", l.expectedClosure ? fmtDate(l.expectedClosure) : null], ["Source", SOURCE_LABEL[l.source]], ["Remarks", l.remarks],
  ];
  const [story] = l.stage === "won" ? await db.select({ id: schema.successStories.id }).from(schema.successStories).where(eq(schema.successStories.leadId, l.id)).limit(1) : [];
  const openFus = fus.filter((x) => !x.fu.doneAt);

  return (
    <div className="space-y-3">
      <Link href="/leads" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />Pipeline</Link>
      <section className="card p-4">
        <div className="flex items-center justify-between text-xs text-mute"><span>{leadCode(l.id)} · created {fmtDate(l.createdAt)}</span>
          <span className={`chip ${l.stage === "won" ? "bg-good text-white" : l.stage === "lost" ? "bg-brand-soft text-brand" : "bg-[#EAF0FB] text-navy"}`}>{STAGE_LABEL[l.stage]}</span></div>
        <h1 className="mt-1 font-display text-[22px] font-extrabold leading-tight">{l.title}</h1>
        <p className="text-sm font-semibold text-brand">{l.customerName}</p>
        {l.description && <p className="mt-2 whitespace-pre-line text-[15px]">{l.description}</p>}
        {closed && (
          <div className={`mt-3 rounded-xl p-3 text-sm ${l.stage === "won" ? "bg-good-soft text-good" : "bg-canvas text-mute"}`}>
            <b>{l.stage === "won" ? `Won ${inr(l.actualValue ?? l.estimatedValue)}` : "Lost"}</b>{l.closedAt && ` on ${fmtDate(l.closedAt)}`}{l.closeReason && <span className="block text-ink">“{l.closeReason}”</span>}
          </div>
        )}
        {l.stage === "won" && (story
          ? <Link href={`/stories#s${story.id}`} className="btn btn-soft mt-3 w-full"><Icon name="star" size={17} />See the success story</Link>
          : <Link href={`/stories/new?lead=${l.id}`} className="btn btn-primary mt-3 w-full"><Icon name="star" size={17} />Share as success story</Link>)}
      </section>

      <section className="card p-4">
        <h2 className="font-display text-[15px] font-bold">Stage</h2>
        <ol className="mt-3 grid grid-cols-5 gap-1" aria-label="Pipeline stages">
          {OPEN_STAGES.map((s, i) => {
            const reached = l.stage === "won" ? true : i <= at && l.stage !== "lost" ? true : l.stage === "lost" && i <= l.furthestStage;
            const current = l.stage === s;
            const body = (
              <>
                <span className={`block h-1.5 rounded-full ${reached ? (l.stage === "lost" ? "bg-mute" : "bg-good") : "bg-line"}`} />
                <span className={`mt-1 block text-center text-[10.5px] leading-tight ${current ? "font-bold text-ink" : "text-mute"}`}>{STAGE_SHORT[s]}</span>
              </>
            );
            return (
              <li key={s}>
                {edit && !current ? (
                  <form action={moveStageAction}><input type="hidden" name="id" value={l.id} /><input type="hidden" name="stage" value={s} />
                    <button className="w-full py-1" aria-label={`${closed ? "Reopen at" : "Move to"} ${STAGE_LABEL[s]}`}>{body}</button></form>
                ) : <div className="py-1" aria-current={current ? "step" : undefined}>{body}</div>}
              </li>
            );
          })}
        </ol>
        {edit && !closed && (() => {
          const next = OPEN_STAGES[at + 1];
          return (
            <div className="mt-3 space-y-2">
              {next && <form action={moveStageAction}><input type="hidden" name="id" value={l.id} /><input type="hidden" name="stage" value={next} /><button className="btn btn-navy w-full">Move to {STAGE_LABEL[next]}<Icon name="chev" size={16} /></button></form>}
              <ClosePanel id={l.id} estimate={l.estimatedValue} today={today} />
            </div>
          );
        })()}
        {edit && closed && <p className="mt-2 text-center text-xs text-mute">Tap a stage to reopen this lead. It never disappears from your history.</p>}
      </section>

      <section className="card p-4">
        <div className="flex flex-wrap items-center justify-between"><h2 className="font-display text-[15px] font-bold">Follow-ups</h2>{edit && !closed && <FollowUpAdd id={l.id} today={today} />}</div>
        {fus.length === 0 ? <p className="mt-1 text-sm text-mute">{closed ? "No follow-ups." : "Plan the next step so it isn't forgotten."}</p> : (
          <ul className="mt-2 divide-y divide-line">
            {fus.map(({ fu, who }) => {
              const overdue = !fu.doneAt && fu.dueDate < today;
              return (
                <li key={fu.id} className="flex items-center gap-3 py-2.5">
                  <span className={`chip w-[4.6rem] flex-none justify-center ${fu.doneAt ? "bg-canvas text-mute line-through" : overdue ? "bg-brand text-white" : fu.dueDate === today ? "bg-warn-soft text-warn" : "bg-canvas text-ink"}`}>{fu.dueDate === today ? "Today" : fmtDate(fu.dueDate)}</span>
                  <span className={`min-w-0 flex-1 text-sm ${fu.doneAt ? "text-mute line-through" : ""}`}>{fu.action}<span className="block text-[11px] text-mute no-underline">{who}{fu.doneNote ? ` · ${fu.doneNote}` : ""}</span></span>
                  {!fu.doneAt && edit && fu.memberId === user.memberId && (
                    <form action={completeFollowUpAction}><input type="hidden" name="id" value={fu.id} /><button aria-label={`Mark done: ${fu.action}`} className="flex h-9 w-9 items-center justify-center rounded-lg bg-good-soft text-good"><Icon name="check" size={17} /></button></form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {openFus.length > 0 && !edit && <p className="mt-1 text-xs text-mute">{openFus.length} open.</p>}
      </section>

      <section className="card divide-y divide-line">
        {[{ p: owner, cap: "Receives the business" }, ...(referrer?.id ? [{ p: referrer, cap: "Referred by" }] : [])].map(({ p, cap }) => (
          <Link key={cap} href={`/members/${p.id}`} className="flex items-center gap-3 p-3.5">
            <Avatar memberId={p.id!} name={p.name!} hasPhoto={!!p.photoAt} version={p.photoAt?.getTime()} size={40} />
            <span><span className="block text-[11px] font-semibold uppercase tracking-wide text-mute">{cap}</span><span className="block font-bold">{p.name}{p.id === user.memberId && " (you)"}</span></span>
          </Link>
        ))}
      </section>

      <section className="card">
        <div className="flex items-center justify-between p-3.5 pb-1"><h2 className="font-display text-[15px] font-bold">Details</h2>{edit && <Link href={`/leads/${l.id}/edit`} className="text-sm font-bold text-brand">Edit</Link>}</div>
        <div className="divide-y divide-line">{facts.filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex justify-between gap-4 p-3.5 text-sm"><span className="text-mute">{k}</span><span className="text-right">{v}</span></div>)}</div>
      </section>

      <div className="flex flex-wrap gap-2">
        {l.oneToOneId && <Link href={`/one-to-one/${l.oneToOneId}`} className="btn btn-soft flex-1"><Icon name="cal" size={16} />The one-to-one</Link>}
        {l.matchId && <Link href={`/matches/${l.matchId}`} className="btn btn-soft flex-1"><Icon name="match" size={16} />The match</Link>}
      </div>

      <section className="space-y-2">
        <h2 className="pt-1 font-display text-[17px] font-extrabold">Activity</h2>
        {edit && <ActivityComposer id={l.id} closed={closed} />}
        <ol className="relative space-y-3 border-l-2 border-line pl-4">
          {acts.map(({ act, who }) => (
            <li key={act.id} className="relative">
              <span className="absolute -left-[27px] top-0 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-navy text-white"><Icon name={ACT_ICON[act.kind] ?? "edit"} size={12} /></span>
              <p className="text-sm">
                <b>{who ?? "Admin"}</b>{" "}
                {act.kind === "created" ? "created this lead" : act.kind === "stage" ? <>moved it {act.fromStage && <>from {STAGE_SHORT[act.fromStage]} </>}to <b>{STAGE_SHORT[act.toStage!]}</b></>
                  : act.kind === "follow_up_done" ? "completed a follow-up" : act.kind === "edited" ? "edited details" : <>logged a {act.kind === "whatsapp" ? "WhatsApp" : act.kind}</>}
              </p>
              {act.body && <p className="mt-0.5 whitespace-pre-line text-sm text-mute">{act.body}</p>}
              <p className="text-[11px] text-mute">{when(act.createdAt)}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
