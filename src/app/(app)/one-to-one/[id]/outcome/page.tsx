import Link from "@/components/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getMeeting, outcomesFor } from "@/lib/one-to-ones";
import { fmtWhen } from "@/lib/time";
import { Icon } from "@/components/icons";
import { OutcomeForm } from "./form";

export default async function OutcomePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const id = Number((await params).id);
  const m = Number.isInteger(id) ? await getMeeting(id) : null;
  if (!m || (user.memberId !== m.requester.id && user.memberId !== m.invitee.id)) notFound();
  const other = user.memberId === m.requester.id ? m.invitee : m.requester;
  const ready = m.status === "completed" || (m.status === "confirmed" && m.startsAt.getTime() <= Date.now() + 30 * 60000);
  const mine = (await outcomesFor(id)).find((o) => o.memberId === user.memberId);
  return (
    <div className="space-y-3">
      <Link href={`/one-to-one/${id}`} className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />Meeting</Link>
      <h1 className="font-display text-[26px] font-extrabold leading-tight">How did it go with {other.name.split(" ")[0]}?</h1>
      <p className="text-sm text-mute">{fmtWhen(m.startsAt)}. Your answers are your own; {other.name.split(" ")[0]} records theirs separately.</p>
      {ready ? <OutcomeForm id={id} otherName={other.name.split(" ")[0]} v={mine ?? {}} />
        : <div className="card p-6 text-sm text-mute">You can record the outcome once the meeting has happened.</div>}
    </div>
  );
}
