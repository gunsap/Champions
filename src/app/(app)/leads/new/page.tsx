import Link from "next/link";
import { and, asc, eq, ne } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/db";
import { getMeeting, outcomesFor } from "@/lib/one-to-ones";
import { getMatch } from "@/lib/match-queries";
import { INDUSTRIES } from "@/lib/gives-asks";
import { Icon } from "@/components/icons";
import { LeadForm } from "./form";

export default async function NewLead({ searchParams }: { searchParams: Promise<{ meeting?: string; match?: string }> }) {
  const user = await requireUser();
  const me = user.memberId;
  if (!me) return <div className="card p-6 text-sm text-mute">Your login is not linked to a member profile yet.</div>;
  const sp = await searchParams;
  let other: { id: number; name: string } | undefined, back = "/business/leads", from = "";
  const defaults: { title?: string; description?: string; nextAction?: string; followUpDate?: string } = {};
  let meetingId: number | undefined, matchId: number | undefined;
  if (sp.meeting) {
    const m = await getMeeting(Number(sp.meeting));
    if (m && (m.requester.id === me || m.invitee.id === me)) {
      meetingId = m.id; back = `/one-to-one/${m.id}`;
      other = m.requester.id === me ? m.invitee : m.requester;
      from = `From your one-to-one with ${other.name}.`;
      const mine = (await outcomesFor(m.id)).find((o) => o.memberId === me);
      defaults.description = mine?.notes ?? m.expectedOpportunity ?? undefined;
      defaults.nextAction = mine?.nextAction ?? undefined;
      defaults.followUpDate = mine?.nextFollowUp ?? undefined;
    }
  } else if (sp.match) {
    const m = await getMatch(Number(sp.match));
    if (m && (m.giver.id === me || m.asker.id === me)) {
      matchId = m.id; back = `/matches/${m.id}`;
      other = m.giver.id === me ? m.asker : m.giver;
      from = `From your Smart Match with ${other.name}.`;
      defaults.title = m.ask.title;
    }
  }
  const mm = schema.members;
  const members = other ? [] : await db.select({ id: mm.id, name: mm.fullName }).from(mm).where(and(eq(mm.status, "active"), ne(mm.id, me))).orderBy(asc(mm.fullName));
  return (
    <div className="space-y-3">
      <Link href={back} className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />Back</Link>
      <h1 className="font-display text-[26px] font-extrabold">New opportunity</h1>
      {from && <p className="rounded-xl bg-good-soft p-3 text-sm text-good">{from} It stays linked to where it came from.</p>}
      <LeadForm meetingId={meetingId} matchId={matchId} other={other} members={members} defaults={defaults} industries={INDUSTRIES} />
      <p className="text-center text-xs text-mute">Only you, {other ? other.name.split(" ")[0] : "the other member"}, the head table and the admin can see it.</p>
    </div>
  );
}
