import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/db";
import { getLead, canSeeLead, leadCode, STAGE_LABEL, SOURCE_LABEL } from "@/lib/leads";
import { formatMobile } from "@/lib/members";
import { inr } from "@/lib/time";
import { Avatar } from "@/components/avatar";
import { Icon } from "@/components/icons";
import { fmtDate } from "@/components/item-card";

const STAGES = ["generated", "contacted", "qualified", "meeting", "proposal", "won"] as const;

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const id = Number((await params).id);
  const row = Number.isInteger(id) ? await getLead(id) : null;
  if (!row || !canSeeLead(user, row.lead)) notFound();
  const { lead: l, owner, referrer } = row;
  if (user.memberId) await db.update(schema.notifications).set({ readAt: new Date() })
    .where(and(eq(schema.notifications.memberId, user.memberId), eq(schema.notifications.link, `/leads/${id}`), isNull(schema.notifications.readAt)));
  const at = STAGES.indexOf(l.stage as (typeof STAGES)[number]);
  const facts: [string, React.ReactNode][] = [
    ["Contact person", l.contactPerson], ["Mobile", l.mobile ? <a href={`tel:+91${l.mobile}`} className="font-semibold text-navy">{formatMobile(l.mobile)}</a> : null],
    ["Email", l.email ? <a href={`mailto:${l.email}`} className="font-semibold text-navy">{l.email}</a> : null], ["Industry", l.industry],
    ["Estimated value", l.estimatedValue != null ? inr(l.estimatedValue) : null], ["Chance", l.probability != null ? `${l.probability}%` : null],
    ["Expected closure", l.expectedClosure ? fmtDate(l.expectedClosure) : null], ["Next action", l.nextAction],
    ["Follow up", l.followUpDate ? fmtDate(l.followUpDate) : null], ["Source", SOURCE_LABEL[l.source]],
  ];
  return (
    <div className="space-y-3">
      <Link href="/business/leads" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />My opportunities</Link>
      <section className="card p-4">
        <div className="flex items-center justify-between text-xs text-mute"><span>{leadCode(l.id)} · created {fmtDate(l.createdAt)}</span><span className="chip bg-good-soft text-good">{STAGE_LABEL[l.stage]}</span></div>
        <h1 className="mt-1 font-display text-[22px] font-extrabold leading-tight">{l.title}</h1>
        <p className="text-sm font-semibold text-brand">{l.customerName}</p>
        {l.description && <p className="mt-2 whitespace-pre-line text-[15px]">{l.description}</p>}
        <ol className="mt-4 flex gap-1" aria-label="Pipeline stage">
          {STAGES.map((s, i) => <li key={s} title={STAGE_LABEL[s]} className={`h-1.5 flex-1 rounded-full ${i <= at ? "bg-good" : "bg-line"}`} />)}
        </ol>
        <p className="mt-1 text-[11px] text-mute">Moving through the pipeline arrives in the next update.</p>
      </section>
      <section className="card divide-y divide-line">
        {[{ p: owner, cap: "Receives the business" }, ...(referrer?.id ? [{ p: referrer, cap: "Referred by" }] : [])].map(({ p, cap }) => (
          <Link key={cap} href={`/members/${p!.id}`} className="flex items-center gap-3 p-3.5">
            <Avatar memberId={p!.id!} name={p!.name!} hasPhoto={!!p!.photoAt} version={p!.photoAt?.getTime()} size={40} />
            <span><span className="block text-[11px] font-semibold uppercase tracking-wide text-mute">{cap}</span><span className="block font-bold">{p!.name}{p!.id === user.memberId && " (you)"}</span></span>
          </Link>
        ))}
      </section>
      <section className="card divide-y divide-line">
        {facts.filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex justify-between gap-4 p-3.5 text-sm"><span className="text-mute">{k}</span><span className="text-right">{v}</span></div>)}
      </section>
      <div className="flex flex-wrap gap-2">
        {l.oneToOneId && <Link href={`/one-to-one/${l.oneToOneId}`} className="btn btn-soft flex-1"><Icon name="cal" size={16} />The one-to-one</Link>}
        {l.matchId && <Link href={`/matches/${l.matchId}`} className="btn btn-soft flex-1"><Icon name="match" size={16} />The match</Link>}
      </div>
    </div>
  );
}
