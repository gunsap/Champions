import Link from "@/components/link";
import { requireUser, isLeadership } from "@/lib/auth";
import { memberDashboard, periodFrom, engagementScores } from "@/lib/analytics";
import { STAGES, STAGE_SHORT } from "@/lib/leads";
import { inr } from "@/lib/time";
import { PeriodFilter } from "@/components/period-filter";
import { ColumnChart, BarList, Steps } from "@/components/charts";
import { Funnel } from "@/components/funnel";
import { Icon } from "@/components/icons";

function Tile({ n, label, href, tone = "text-navy" }: { n: number | string; label: string; href?: string; tone?: string }) {
  const inner = <><div className={`font-display text-xl font-extrabold leading-tight ${tone}`}>{n}</div><div className="text-[11px] leading-tight text-mute">{label}</div></>;
  return href ? <Link href={href} className="card p-2.5 text-center">{inner}</Link> : <div className="card p-2.5 text-center">{inner}</div>;
}

export default async function MyDashboard({ searchParams }: { searchParams: Promise<{ period?: string; from?: string; to?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  if (!user.memberId) return <div className="card p-6 text-sm text-mute">Your login is not linked to a member profile. {isLeadership(user) && <Link href="/dashboard/chapter" className="font-bold text-brand">Open the chapter dashboard</Link>}</div>;
  const p = periodFrom(sp.period, sp.from, sp.to);
  const [d, [eng]] = await Promise.all([memberDashboard(user.memberId, p), engagementScores(user.memberId)]);
  const k = d.k;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-[26px] font-extrabold">My Dashboard</h1>
        {isLeadership(user) && <Link href="/dashboard/chapter" className="btn btn-soft px-3 text-[13px]">Chapter</Link>}
      </div>
      <PeriodFilter base="/dashboard" p={p} />
      {eng && (
        <Link href="/dashboard/engagement" className="card flex items-center gap-4 p-4">
          <div className="relative h-16 w-16 flex-none">
            <svg viewBox="0 0 36 36" className="h-16 w-16 -rotate-90"><circle cx="18" cy="18" r="15.5" fill="none" stroke="#E6E8EC" strokeWidth="3.5" /><circle cx="18" cy="18" r="15.5" fill="none" stroke="#C8102E" strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${(eng.total / 100) * 97.4} 97.4`} /></svg>
            <span className="absolute inset-0 flex items-center justify-center font-display text-lg font-extrabold">{eng.total}</span>
          </div>
          <div className="flex-1"><p className="font-display font-bold">Engagement score</p><p className="text-xs text-mute">Last 90 days of profile, Gives/Asks, one-to-ones, follow-ups and referrals. See how it&apos;s worked out.</p></div>
          <Icon name="chev" size={18} className="text-mute" />
        </Link>
      )}
      <div className="grid grid-cols-3 gap-2">
        <Tile n={`${k.gives}/5`} label="Gives" href="/business/gives" /><Tile n={`${k.asks}/5`} label="Asks" href="/business/asks" /><Tile n={k.active_matches} label="Active matches" href="/matches" />
        <Tile n={k.new_matches} label="New matches" href="/matches" tone={k.new_matches ? "text-brand" : "text-navy"} /><Tile n={k.o2o_done} label="1-2-1s completed" href="/one-to-one?tab=history" /><Tile n={k.pending_follow_ups} label="Pending follow-ups" href="/follow-ups" tone={k.pending_follow_ups ? "text-warn" : "text-navy"} />
        <Tile n={k.leads} label="Leads generated" href="/leads" /><Tile n={k.contacted} label="Leads contacted" href="/leads" /><Tile n={k.negotiation} label="In negotiation" href="/leads" />
        <Tile n={k.won} label="Won" tone="text-good" /><Tile n={k.lost} label="Lost" tone="text-mute" /><Tile n={k.referrals_given} label="Referrals given" href="/leads?view=referred" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Tile n={inr(k.pipeline_value) || "₹0"} label="Total pipeline value" /><Tile n={inr(k.won_value) || "₹0"} label="Won business value" tone="text-good" />
      </div>
      <Funnel s={{ total: d.funnel.total, contacted: d.funnel.contacted, qualified: d.funnel.qualified, negotiation: d.funnel.negotiation, won: d.funnel.won, wonValue: d.funnel.won_value }} title="Lead-to-customer funnel" />
      <BarList title="Lead status" data={STAGES.map((s) => ({ label: STAGE_SHORT[s], value: d.byStage[s] ?? 0 }))} highlight={{ Won: "#15803D", Lost: "#9AA0AC" }} />
      <ColumnChart title="Leads generated per month" data={d.monthlyLeads} />
      <ColumnChart title="Business won per month" data={d.monthlyWon} money tone="good" empty="No business won in the last 6 months yet." />
      <Steps title="Give-to-Ask match conversion" steps={[["Matches", d.matchConv.matches], ["Connected", d.matchConv.connected], ["Met 1-2-1", d.matchConv.met], ["Opportunity", d.matchConv.opportunity]]} note="Add Gives and Asks to get matches." />
      <Steps title="One-to-one to lead conversion" steps={[["1-2-1s done", d.o2oConv.completed], ["Led to a lead", d.o2oConv.with_lead], ["Lead won", d.o2oConv.with_won]]} note="Complete a one-to-one to see this." />
      <p className="text-center text-[11px] text-mute">{p.label}. Leads count business you receive; each lead is counted once.</p>
    </div>
  );
}
