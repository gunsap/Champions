import Link from "@/components/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/db";
import { getLead, canSeeLead } from "@/lib/leads";
import { StoryForm } from "@/components/chapter-forms";
import { Icon } from "@/components/icons";
import { istDay } from "@/lib/time";

export default async function NewStory({ searchParams }: { searchParams: Promise<{ lead?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const m = schema.members;
  const members = (await db.select({ id: m.id, name: m.fullName }).from(m).where(eq(m.status, "active")).orderBy(asc(m.fullName)));
  const today = istDay(new Date());
  let v: Parameters<typeof StoryForm>[0]["v"] = { receivingMemberId: user.memberId ?? undefined };
  if (sp.lead) {
    const row = await getLead(Number(sp.lead));
    if (!row || !canSeeLead(user, row.lead)) notFound();
    const l = row.lead;
    const [dup] = await db.select({ id: schema.successStories.id }).from(schema.successStories).where(eq(schema.successStories.leadId, l.id)).limit(1);
    if (dup) return (
      <div className="space-y-3"><p className="card p-4 text-sm">This lead already has a success story. <Link href={`/stories#s${dup.id}`} className="font-bold text-brand">See it</Link></p></div>
    );
    v = { leadId: l.id, title: l.title, referringMemberId: l.referringMemberId, receivingMemberId: l.ownerMemberId, customer: l.customerName,
      businessValue: l.actualValue ?? l.estimatedValue, storyDate: l.closedAt && l.closedAt <= today ? l.closedAt : today, description: l.closeReason };
  }
  return (
    <div className="space-y-3">
      <Link href={sp.lead ? `/leads/${sp.lead}` : "/stories"} className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />Back</Link>
      <h1 className="font-display text-[26px] font-extrabold">Share a success story</h1>
      <p className="text-sm text-mute">Thank the member who referred you. The story appears in the chapter feed and both members are notified.</p>
      <StoryForm members={members} me={user.memberId} v={v} today={today} />
    </div>
  );
}
