import Link from "@/components/link";
import { asc, eq } from "drizzle-orm";
import { requireUser, isLeadership } from "@/lib/auth";
import { notFound } from "next/navigation";
import { db, schema } from "@/db";
import { chapterDashboard, periodFrom, leaderboard } from "@/lib/analytics";
import { inr } from "@/lib/time";
import { PeriodFilter } from "@/components/period-filter";
import { ColumnChart } from "@/components/charts";
import { Funnel } from "@/components/funnel";
import { Avatar } from "@/components/avatar";
import { Icon } from "@/components/icons";

function Tile({ n, label, tone = "text-navy" }: { n: number | string; label: string; tone?: string }) {
  return <div className="card p-2.5 text-center"><div className={`font-display text-xl font-extrabold leading-tight ${tone}`}>{n}</div><div className="text-[11px] leading-tight text-mute">{label}</div></div>;
}

export default async function ChapterDashboard({ searchParams }: { searchParams: Promise<{ period?: string; from?: string; to?: string; member?: string }> }) {
  const user = await requireUser();
  if (!isLeadership(user)) notFound();
  const sp = await searchParams;
  const p = periodFrom(sp.period, sp.from, sp.to);
  const memberId = sp.member && /^\d+$/.test(sp.member) ? Number(sp.member) : undefined;
  const m = schema.members;
  const members = await db.select({ id: m.id, name: m.fullName }).from(m).where(eq(m.status, "active")).orderBy(asc(m.fullName));
  const [d, board] = await Promise.all([chapterDashboard(p, memberId), leaderboard(p)]);
  const k = d.k;
  const who = memberId ? members.find((x) => x.id === memberId)?.name : null;
  return (
    <div className="space-y-3">
      <Link href="/dashboard" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />My Dashboard</Link>
      <h1 className="font-display text-[26px] font-extrabold leading-tight">Chapter Dashboard</h1>
      <PeriodFilter base="/dashboard/chapter" p={p} extra={{ period: sp.period, from: sp.from, to: sp.to, member: sp.member }} members={members} />
      {who && <p className="flex items-center justify-between rounded-xl bg-[#EAF0FB] p-2.5 text-sm text-navy"><span>Showing activity involving <b>{who}</b></span><Link href={`/dashboard/chapter${sp.period ? `?period=${sp.period}` : ""}`} className="font-bold">Clear</Link></p>}
      <div className="grid grid-cols-3 gap-2">
        <Tile n={k.members} label="Active members" /><Tile n={k.members_gives} label="Members with Gives" /><Tile n={k.members_asks} label="Members with Asks" />
        <Tile n={k.gives} label="Total Gives" /><Tile n={k.asks} label="Total Asks" /><Tile n={k.matches} label="Smart matches" />
        <Tile n={k.accepted} label="Accepted matches" /><Tile n={k.o2o} label="One-to-ones" /><Tile n={k.o2o_done} label="Completed 1-2-1s" />
        <Tile n={k.leads} label="Leads generated" /><Tile n={k.qualified} label="Qualified leads" /><Tile n={k.negotiation} label="In negotiation" />
        <Tile n={k.won} label="Won leads" tone="text-good" /><Tile n={k.lost} label="Lost leads" tone="text-mute" /><Tile n={k.customers} label="Unique customers" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Tile n={inr(k.pipeline_value) || "₹0"} label="Estimated pipeline value" /><Tile n={inr(k.won_value) || "₹0"} label="Confirmed business value" tone="text-good" />
      </div>
      <Funnel s={{ total: d.funnel.total, contacted: d.funnel.contacted, qualified: d.funnel.qualified, negotiation: d.funnel.negotiation, won: d.funnel.won, wonValue: d.funnel.won_value }} title="Chapter funnel: leads to won customers" />
      <p className="-mt-1 text-center text-[11px] text-mute">Each lead counted once at the furthest stage it reached · {k.won_customers} unique customers won from {k.won} won leads.</p>
      <ColumnChart title="Leads generated per month" data={d.monthlyLeads} />
      <ColumnChart title="Confirmed business per month" data={d.monthlyWon} money tone="good" empty="No business won in the last 6 months yet." />
      <section className="card">
        <div className="flex items-baseline justify-between p-4 pb-2"><h2 className="font-display text-[15px] font-bold">Member leaderboard</h2><Link href="/dashboard/engagement" className="text-xs font-bold text-brand">Engagement scores</Link></div>
        <div className="grid grid-cols-[1.4rem_1fr_repeat(3,2.4rem)_4.2rem] gap-x-1.5 px-4 pb-1 text-[10.5px] font-semibold text-mute"><span>#</span><span>Member</span><span className="text-center">1-2-1</span><span className="text-center">Given</span><span className="text-center">Won</span><span className="text-right">Value</span></div>
        <ol className="divide-y divide-line">
          {board.slice(0, 25).map((r, i) => (
            <li key={r.id}><Link href={`/dashboard/chapter?member=${r.id}${sp.period ? `&period=${sp.period}` : ""}`} className="grid grid-cols-[1.4rem_1fr_repeat(3,2.4rem)_4.2rem] items-center gap-x-1.5 px-4 py-2">
              <span className="text-xs font-bold text-mute">{i + 1}</span>
              <span className="flex min-w-0 items-center gap-2"><Avatar memberId={r.id} name={r.name} hasPhoto={!!r.photo_at} version={r.photo_at ? new Date(r.photo_at).getTime() : undefined} size={26} radius={8} /><span className="truncate text-[13px] font-semibold">{r.name}</span></span>
              <span className="text-center font-display text-sm font-bold">{r.o2o}</span>
              <span className="text-center font-display text-sm font-bold">{r.given}</span>
              <span className="text-center font-display text-sm font-bold text-good">{r.won}</span>
              <span className="text-right text-[11px] font-semibold">{r.won_value ? inr(r.won_value) : "–"}</span>
            </Link></li>
          ))}
        </ol>
        <p className="px-4 pb-3 pt-1 text-[11px] text-mute">Ranked by referrals given, then one-to-ones, then won business. Tap a member to filter.</p>
      </section>
    </div>
  );
}
