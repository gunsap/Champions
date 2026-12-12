import Link from "@/components/link";
import type { MatchItem } from "@/lib/match-queries";
import type { Thresholds } from "@/lib/match-core";
import { setMatchStatusAction } from "@/app/actions/matches";
import { Avatar } from "./avatar";
import { Icon } from "./icons";
import { ScoreRing } from "./score";

export const STATUS_LABEL: Record<string, string> = {
  new: "New", viewed: "Viewed", interested: "Interested", connection_requested: "Connection requested", accepted: "Connected",
  one_to_one_scheduled: "One-to-one scheduled", one_to_one_completed: "One-to-one done", opportunity_created: "Opportunity created",
  not_relevant: "Not relevant", closed: "Closed",
};
const STATUS_TONE: Record<string, string> = {
  new: "bg-brand text-white", viewed: "bg-canvas text-mute", interested: "bg-[#EAF0FB] text-navy", connection_requested: "bg-warn-soft text-warn",
  accepted: "bg-good-soft text-good", not_relevant: "bg-canvas text-mute", closed: "bg-canvas text-mute",
};
export function StatusChip({ status }: { status: string }) {
  return <span className={`chip ${STATUS_TONE[status] ?? "bg-good-soft text-good"}`}>{STATUS_LABEL[status] ?? status}</span>;
}

export function StatusButton({ id, act, label, tone = "btn-soft", icon }: { id: number; act: string; label: string; tone?: string; icon?: Parameters<typeof Icon>[0]["name"] }) {
  return (
    <form action={setMatchStatusAction} className="contents">
      <input type="hidden" name="id" value={id} /><input type="hidden" name="act" value={act} />
      <button className={`btn ${tone} flex-1 px-2 text-[13px]`}>{icon && <Icon name={icon} size={15} />}{label}</button>
    </form>
  );
}

type Person = MatchItem["giver"];
function PersonRow({ p, caption }: { p: Person; caption: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <Avatar memberId={p.id} name={p.name} hasPhoto={!!p.photoAt} version={p.photoAt?.getTime()} size={46} radius={12} />
      <span className="min-w-0 leading-tight">
        <span className="block text-[11px] font-semibold uppercase tracking-wide text-mute">{caption}</span>
        <span className="block truncate text-[15px] font-bold">{p.name}</span>
        <span className="block truncate text-xs text-mute">{[p.category, p.company].filter(Boolean).join(" · ")}</span>
      </span>
    </div>
  );
}

/** One match from the viewer's side. viewer = member id, or null for leadership's chapter view. */
export function MatchCard({ m, viewer, t }: { m: MatchItem; viewer: number | null; t: Thresholds }) {
  const iGive = viewer === m.giver.id, iAsk = viewer === m.asker.id;
  const other = iGive ? m.asker : m.giver;
  const unseen = (iGive && !m.giverSeenAt) || (iAsk && !m.askerSeenAt);
  return (
    <article className={`card overflow-hidden ${unseen ? "ring-2 ring-brand/30" : ""}`}>
      <Link href={`/matches/${m.id}`} className="block p-3.5">
        <div className="flex items-start justify-between gap-3">
          {viewer ? <PersonRow p={other} caption={iGive ? "Needs your help" : "Can help you"} /> : (
            <div className="min-w-0 space-y-2"><PersonRow p={m.giver} caption="Gives" /><PersonRow p={m.asker} caption="Asks" /></div>
          )}
          <ScoreRing score={m.score} t={t} />
        </div>
        <div className="mt-3 space-y-1.5">
          <p className="flex gap-2 rounded-xl bg-good-soft/60 p-2.5 text-sm"><Icon name="hand" size={16} className="mt-0.5 flex-none text-good" />
            <span><span className="font-semibold text-good">{iGive ? "Your Give" : viewer ? "Their Give" : "Give"}:</span> {m.give.title}</span></p>
          <p className="flex gap-2 rounded-xl bg-brand-soft/60 p-2.5 text-sm"><Icon name="search" size={16} className="mt-0.5 flex-none text-brand" />
            <span><span className="font-semibold text-brand">{iAsk ? "Your Ask" : viewer ? "Their Ask" : "Ask"}:</span> {m.ask.title}</span></p>
        </div>
        {m.reasons.length > 0 && <p className="mt-2 text-xs text-mute"><b className="text-ink">Why:</b> {m.reasons.join(" · ")}</p>}
        <div className="mt-2 flex items-center gap-1.5">
          <StatusChip status={unseen ? "new" : m.status === "new" ? "viewed" : m.status} />
          <span className="text-[11px] text-mute">{m.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
          <Icon name="chev" size={16} className="ml-auto text-mute" />
        </div>
      </Link>
    </article>
  );
}
