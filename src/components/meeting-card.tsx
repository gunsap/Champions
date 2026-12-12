import Link from "@/components/link";
import type { Meeting } from "@/lib/one-to-ones";
import { TZ, fmtTime } from "@/lib/time";
import { Avatar } from "./avatar";
import { Icon } from "./icons";

export const MEETING_LABEL: Record<string, string> = {
  requested: "Requested", proposed: "New time proposed", confirmed: "Confirmed", completed: "Completed", cancelled: "Cancelled", declined: "Declined",
};
const TONE: Record<string, string> = {
  requested: "bg-warn-soft text-warn", proposed: "bg-warn-soft text-warn", confirmed: "bg-good-soft text-good",
  completed: "bg-[#EAF0FB] text-navy", cancelled: "bg-canvas text-mute", declined: "bg-canvas text-mute",
};
export function MeetingChip({ status }: { status: string }) {
  return <span className={`chip ${TONE[status]}`}>{MEETING_LABEL[status] ?? status}</span>;
}

export function MeetingCard({ m, me, note, highlight }: { m: Meeting; me: number | null; note?: string; highlight?: boolean }) {
  const other = me === m.requester.id ? m.invitee : me === m.invitee.id ? m.requester : null;
  const day = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, day: "numeric" }).format(m.startsAt);
  const mon = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, month: "short" }).format(m.startsAt);
  const wd = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, weekday: "short" }).format(m.startsAt);
  return (
    <Link href={`/one-to-one/${m.id}`} className={`card flex items-center gap-3 p-3 ${highlight ? "ring-2 ring-brand/30" : ""}`}>
      <span className={`flex h-14 w-12 flex-none flex-col items-center justify-center rounded-xl ${m.status === "confirmed" ? "bg-navy text-white" : "bg-canvas text-ink"}`}>
        <span className="text-[10px] font-semibold uppercase opacity-80">{wd}</span>
        <span className="font-display text-lg font-extrabold leading-none">{day}</span>
        <span className="text-[10px] font-semibold uppercase opacity-80">{mon}</span>
      </span>
      <span className="min-w-0 flex-1">
        {other ? (
          <span className="flex items-center gap-2">
            <Avatar memberId={other.id} name={other.name} hasPhoto={!!other.photoAt} version={other.photoAt?.getTime()} size={26} radius={8} />
            <span className="truncate text-[15px] font-bold">{other.name}</span>
          </span>
        ) : <span className="block truncate text-sm font-bold">{m.requester.name} &amp; {m.invitee.name}</span>}
        <span className="mt-0.5 flex items-center gap-1.5 text-xs text-mute">
          <Icon name={m.mode === "online" ? "globe" : "pin"} size={13} />{fmtTime(m.startsAt)} · {m.mode === "online" ? "Online" : m.location ?? "In person"}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-1.5">
          <MeetingChip status={m.status} />
          {note && <span className="text-[11px] font-bold text-brand">{note}</span>}
          {m.leads > 0 && <span className="chip bg-good-soft text-good">{m.leads} opportunity</span>}
        </span>
      </span>
      <Icon name="chev" size={18} className="text-mute" />
    </Link>
  );
}
