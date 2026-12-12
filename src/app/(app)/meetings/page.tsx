import Link from "@/components/link";
import { requireUser, isLeadership } from "@/lib/auth";
import { meetingsList } from "@/lib/chapter";
import { fmtDayLabel } from "@/lib/time";
import { Icon } from "@/components/icons";

export default async function Meetings() {
  const user = await requireUser();
  const lead = isLeadership(user);
  const { upcoming, past } = await meetingsList();
  return (
    <div className="space-y-3">
      <Link href="/business" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />My Business</Link>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-[26px] font-extrabold">Weekly meetings</h1>
        {lead && <Link href="/meetings/new" className="btn btn-primary px-3 text-[13px]"><Icon name="plus" size={16} />New</Link>}
      </div>
      <h2 className="font-display text-[15px] font-bold">Coming up</h2>
      {upcoming.length === 0 ? <p className="card p-4 text-sm text-mute">{lead ? "Plan the next chapter meeting with New." : "The head table hasn't posted the next meeting yet."}</p> : (
        <ul className="space-y-2">{upcoming.map((m) => (
          <li key={m.id}><Link href={`/meetings/${m.id}`} className="card flex items-center gap-3 p-3.5">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy text-white"><Icon name="users" size={20} /></span>
            <span className="min-w-0 flex-1"><span className="block font-bold">{fmtDayLabel(m.meetingDate)}</span><span className="block truncate text-xs text-mute">{m.theme ?? "Chapter meeting"}</span></span>
            <Icon name="chev" size={18} className="text-mute" />
          </Link></li>
        ))}</ul>
      )}
      {past.length > 0 && (
        <>
          <h2 className="pt-1 font-display text-[15px] font-bold">Past meetings</h2>
          <ul className="card divide-y divide-line">{past.map(({ m, present, marked, visitors }) => (
            <li key={m.id}><Link href={`/meetings/${m.id}`} className="flex items-center gap-3 p-3.5">
              <span className="min-w-0 flex-1"><span className="block text-sm font-bold">{fmtDayLabel(m.meetingDate)}</span><span className="block truncate text-xs text-mute">{m.theme ?? "Chapter meeting"}</span></span>
              <span className="text-right text-xs text-mute">{marked ? <><b className="text-ink">{present}</b> attended</> : "No attendance"}{visitors ? <span className="block">{visitors} visitors</span> : null}</span>
            </Link></li>
          ))}</ul>
        </>
      )}
    </div>
  );
}
