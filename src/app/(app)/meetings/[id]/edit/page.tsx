import Link from "@/components/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireUser, isLeadership } from "@/lib/auth";
import { db, schema } from "@/db";
import { MeetingForm } from "@/components/chapter-forms";
import { Icon } from "@/components/icons";

export default async function EditMeeting({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!isLeadership(user)) notFound();
  const id = Number((await params).id);
  const [m] = Number.isInteger(id) ? await db.select().from(schema.weeklyMeetings).where(eq(schema.weeklyMeetings.id, id)).limit(1) : [];
  if (!m) notFound();
  return (
    <div className="space-y-3">
      <Link href={`/meetings/${id}`} className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />Meeting</Link>
      <h1 className="font-display text-[26px] font-extrabold">Edit meeting</h1>
      <MeetingForm v={m} />
    </div>
  );
}
