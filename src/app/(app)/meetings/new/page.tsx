import Link from "@/components/link";
import { notFound } from "next/navigation";
import { requireUser, isLeadership } from "@/lib/auth";
import { MeetingForm } from "@/components/chapter-forms";
import { Icon } from "@/components/icons";

export default async function NewMeeting() {
  const user = await requireUser();
  if (!isLeadership(user)) notFound();
  return (
    <div className="space-y-3">
      <Link href="/meetings" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />Weekly meetings</Link>
      <h1 className="font-display text-[26px] font-extrabold">New chapter meeting</h1>
      <MeetingForm v={{}} />
    </div>
  );
}
