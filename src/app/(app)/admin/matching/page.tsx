import Link from "@/components/link";
import { sql } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { db, schema } from "@/db";
import { getThresholds } from "@/lib/settings";
import { Icon } from "@/components/icons";
import { ThresholdForm } from "./form";

export default async function MatchingSettings() {
  await requireRole("admin");
  const t = await getThresholds();
  const mt = schema.matches;
  const [s] = await db.select({
    current: sql<number>`count(*) filter (where ${mt.current} and ${mt.score} >= ${t.potential})::int`,
    excellent: sql<number>`count(*) filter (where ${mt.current} and ${mt.score} >= ${t.excellent})::int`,
    connected: sql<number>`count(*) filter (where ${mt.status} in ('accepted','one_to_one_scheduled','one_to_one_completed','opportunity_created'))::int`,
  }).from(mt);
  const [g] = await db.select({ n: sql<number>`count(*) filter (where active)::int`, m: sql<number>`count(distinct member_id) filter (where active)::int` }).from(schema.gives);
  const [a] = await db.select({ n: sql<number>`count(*) filter (where active)::int`, m: sql<number>`count(distinct member_id) filter (where active)::int` }).from(schema.asks);
  const tiles: [string, number][] = [["Active Gives", g.n], ["Active Asks", a.n], ["Members with Gives", g.m], ["Members with Asks", a.m], ["Current matches", s.current], ["Excellent", s.excellent], ["Connected", s.connected]];
  return (
    <div className="space-y-3">
      <Link href="/admin" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />Admin</Link>
      <h1 className="font-display text-[26px] font-extrabold">Smart matching</h1>
      <div className="grid grid-cols-2 gap-2">
        {tiles.map(([l, n]) => <div key={l} className="card p-3"><div className="font-display text-2xl font-extrabold text-navy">{n}</div><div className="text-xs text-mute">{l}</div></div>)}
      </div>
      <h2 className="pt-1 font-display text-[15px] font-bold">Match score thresholds</h2>
      <ThresholdForm t={t} />
      <section className="card p-4 text-sm text-mute">
        <h2 className="mb-1 font-display text-[15px] font-bold text-ink">How the score works</h2>
        Keywords 35%, description text 20%, industry 20%, business category 10%, target designation 10%, company type 5%. Only parts both members filled in are counted. Common business synonyms are treated as the same (for example hospital and healthcare, CFO and finance head). A match resting on a single shared idea is capped, so thin entries can&apos;t look excellent. No external AI service is used.
      </section>
    </div>
  );
}
