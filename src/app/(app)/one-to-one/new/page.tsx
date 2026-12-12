import Link from "@/components/link";
import { and, asc, eq, ne } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/db";
import { getMatch } from "@/lib/match-queries";
import { istDay, toIstParts } from "@/lib/time";
import { Icon } from "@/components/icons";
import { RequestForm } from "./form";

export default async function NewOneToOne({ searchParams }: { searchParams: Promise<{ with?: string; match?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  if (!user.memberId) return <div className="card p-6 text-sm text-mute">Your login is not linked to a member profile yet.</div>;
  const m = schema.members, c = schema.categories;
  const members = await db.select({ id: m.id, name: m.fullName, category: c.name }).from(m).leftJoin(c, eq(m.categoryId, c.id))
    .where(and(eq(m.status, "active"), ne(m.id, user.memberId))).orderBy(asc(m.fullName));
  const match = sp.match ? await getMatch(Number(sp.match)) : null;
  const validMatch = match && [match.giver.id, match.asker.id].includes(user.memberId) ? match : null;
  const withId = validMatch ? (validMatch.giver.id === user.memberId ? validMatch.asker.id : validMatch.giver.id) : sp.with ? Number(sp.with) : undefined;
  const agenda = validMatch ? `Discuss: “${validMatch.give.title}” for “${validMatch.ask.title}”` : undefined;

  // Quick picks: the next three weekdays at 10:00 and 16:00 (India time).
  const quick: { label: string; date: string; time: string }[] = [];
  for (let i = 1; quick.length < 6 && i < 10; i++) {
    const d = new Date(Date.now() + i * 86400000);
    const dateStr = istDay(d);
    const wd = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short" }).format(d);
    if (wd === "Sun") continue;
    const lbl = i === 1 ? "Tomorrow" : wd;
    quick.push({ label: `${lbl} 10 am`, date: dateStr, time: "10:00" }, { label: `${lbl} 4 pm`, date: dateStr, time: "16:00" });
  }
  return (
    <div className="space-y-3">
      <Link href="/one-to-one" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />One-to-One</Link>
      <h1 className="font-display text-[26px] font-extrabold">Request a one-to-one</h1>
      {validMatch && <p className="rounded-xl bg-good-soft p-3 text-sm text-good">From your {validMatch.score}% match. They&apos;ll see why you want to meet.</p>}
      <RequestForm members={members} withId={withId} matchId={validMatch?.id} defaultDate={quick[0]?.date ?? toIstParts(new Date()).date} today={toIstParts(new Date()).date} quick={quick} agenda={agenda} />
    </div>
  );
}
