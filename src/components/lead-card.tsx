import Link from "@/components/link";
import type { LeadRow } from "@/lib/leads";
import { leadCode } from "@/lib/leads";
import { inr, istDay } from "@/lib/time";
import { fmtDate } from "./item-card";
import { Avatar } from "./avatar";
import { Icon } from "./icons";

export function LeadCard({ r, me, compact }: { r: LeadRow; me: number | null; compact?: boolean }) {
  const { lead: l, owner, referrer } = r;
  const other = l.ownerMemberId === me ? referrer : owner;
  const today = istDay(new Date());
  const overdue = r.nextDue && r.nextDue < today;
  const dueToday = r.nextDue === today;
  const value = l.stage === "won" ? l.actualValue ?? l.estimatedValue : l.estimatedValue;
  return (
    <Link href={`/leads/${l.id}`} className={`card block p-3 ${overdue ? "border-brand/40" : ""}`}>
      <div className="flex items-center justify-between text-[11px] text-mute"><span>{leadCode(l.id)}</span>{value ? <b className={`font-display text-[13px] ${l.stage === "won" ? "text-good" : "text-navy"}`}>{inr(value)}</b> : null}</div>
      <p className="mt-0.5 line-clamp-2 text-sm font-bold leading-snug">{l.title}</p>
      <p className="truncate text-xs text-mute">{l.customerName}</p>
      {!compact && (
        <div className="mt-2 flex items-center justify-between gap-2">
          {other?.id ? <span className="flex min-w-0 items-center gap-1.5 text-[11px] text-mute"><Avatar memberId={other.id} name={other.name!} hasPhoto={!!other.photoAt} version={other.photoAt?.getTime()} size={20} radius={6} /><span className="truncate">{l.ownerMemberId === me ? "from" : "for"} {other.name?.split(" ")[0]}</span></span> : <span />}
          {r.nextDue && l.stage !== "won" && l.stage !== "lost" && (
            <span className={`chip flex-none gap-1 text-[11px] ${overdue ? "bg-brand text-white" : dueToday ? "bg-warn-soft text-warn" : "bg-canvas text-mute"}`}><Icon name="cal" size={11} />{overdue ? "Overdue" : dueToday ? "Today" : fmtDate(r.nextDue)}</span>
          )}
        </div>
      )}
    </Link>
  );
}
