import Link from "@/components/link";
import { requireUser, isLeadership } from "@/lib/auth";
import { listLeads, pipelineStats, STAGES, STAGE_SHORT } from "@/lib/leads";
import { inr } from "@/lib/time";
import { LeadCard } from "@/components/lead-card";
import { Funnel } from "@/components/funnel";
import { Tabs } from "@/components/tabs";
import { Icon } from "@/components/icons";

const DOT: Record<string, string> = { generated: "bg-mute", contacted: "bg-navy/60", qualified: "bg-navy/80", meeting: "bg-navy", proposal: "bg-warn", won: "bg-good", lost: "bg-brand" };

export default async function Pipeline({ searchParams }: { searchParams: Promise<{ view?: string; q?: string; stage?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const me = user.memberId;
  const lead = isLeadership(user);
  const view = sp.view === "referred" || sp.view === "chapter" ? sp.view : me ? "mine" : "chapter";
  const scope = view === "chapter" && lead ? "all" : view === "referred" ? "referred" : "mine";
  if (scope !== "all" && !me) return <div className="card p-6 text-sm text-mute">Your login is not linked to a member profile.</div>;
  const [rows, stats] = await Promise.all([listLeads({ scope, memberId: me, q: sp.q }), pipelineStats(scope === "all" ? null : scope === "mine" ? me : null)]);
  const tabs = [...(me ? [{ href: "/leads", label: "For me" }, { href: "/leads?view=referred", label: "I referred" }] : []), ...(lead ? [{ href: "/leads?view=chapter", label: "Chapter" }] : [])];
  const active = view === "mine" ? "/leads" : `/leads?view=${view}`;
  const cols = STAGES.map((s) => ({ s, items: rows.filter((r) => r.lead.stage === s) }));
  const referredValue = rows.reduce((t, r) => t + (r.lead.stage === "won" ? r.lead.actualValue ?? 0 : 0), 0);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-[26px] font-extrabold">Pipeline</h1>
        {me && <Link href="/leads/new" className="btn btn-primary px-3 text-[13px]"><Icon name="plus" size={16} />New lead</Link>}
      </div>
      {tabs.length > 1 && <Tabs active={active} items={tabs} />}
      {view !== "referred" ? (
        <div className="grid grid-cols-3 gap-2">
          <div className="card p-2.5 text-center"><div className="font-display text-lg font-extrabold text-navy">{inr(stats.pipelineValue) || "₹0"}</div><div className="text-[11px] text-mute">Open pipeline</div></div>
          <div className="card p-2.5 text-center"><div className="font-display text-lg font-extrabold text-good">{inr(stats.wonValue) || "₹0"}</div><div className="text-[11px] text-mute">Won business</div></div>
          <div className="card p-2.5 text-center"><div className="font-display text-lg font-extrabold text-brand">{stats.winRate}%</div><div className="text-[11px] text-mute">Win rate</div></div>
          <div className="card p-2.5 text-center"><div className="font-display text-lg font-extrabold text-navy">{stats.open}</div><div className="text-[11px] text-mute">Open leads</div></div>
          <div className="card p-2.5 text-center"><div className="font-display text-lg font-extrabold text-navy">{stats.customers}</div><div className="text-[11px] text-mute">Unique customers</div></div>
          <div className="card p-2.5 text-center"><div className="font-display text-lg font-extrabold text-navy">{inr(Math.round(stats.weightedValue)) || "₹0"}</div><div className="text-[11px] text-mute">Weighted value</div></div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <div className="card p-2.5 text-center"><div className="font-display text-lg font-extrabold text-navy">{rows.length}</div><div className="text-[11px] text-mute">Referrals given</div></div>
          <div className="card p-2.5 text-center"><div className="font-display text-lg font-extrabold text-good">{inr(referredValue) || "₹0"}</div><div className="text-[11px] text-mute">Business they won</div></div>
        </div>
      )}
      {view !== "referred" && stats.total > 0 && <Funnel s={stats} />}
      <form role="search" className="flex h-11 items-center gap-2 rounded-2xl border border-line bg-white px-3">
        {view !== "mine" && <input type="hidden" name="view" value={view} />}
        <Icon name="search" size={17} className="text-mute" />
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Search title, customer or member" aria-label="Search leads" className="h-full flex-1 bg-transparent outline-none" />
      </form>
      {rows.length === 0 ? (
        <div className="card p-6 text-center text-sm text-mute">
          {sp.q ? "No leads match that search." : view === "referred" ? "Referrals you pass to other members will show here." : "No leads yet. They come from one-to-ones, Smart Matches and referrals."}
          {!sp.q && me && <div className="mt-3"><Link href="/leads/new" className="font-bold text-brand">Add a lead</Link></div>}
        </div>
      ) : (
        <>
          <nav aria-label="Stages" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1">
            {cols.map(({ s, items }) => (
              <a key={s} href={`#col-${s}`} className="chip flex-none gap-1.5 border border-line bg-white text-ink"><span className={`h-2 w-2 rounded-full ${DOT[s]}`} />{STAGE_SHORT[s]} <b>{items.length}</b></a>
            ))}
          </nav>
          <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3" aria-label="Pipeline board">
            {cols.map(({ s, items }) => {
              const value = items.reduce((t, r) => t + ((s === "won" ? r.lead.actualValue ?? r.lead.estimatedValue : r.lead.estimatedValue) ?? 0), 0);
              return (
                <section key={s} id={`col-${s}`} className="w-[78%] max-w-[300px] flex-none snap-start rounded-2xl bg-[#ECEEF2] p-2" aria-label={`${STAGE_SHORT[s]}, ${items.length} leads`}>
                  <header className="flex items-center justify-between px-1.5 pb-2 pt-1">
                    <span className="flex items-center gap-1.5 text-[13px] font-bold"><span className={`h-2 w-2 rounded-full ${DOT[s]}`} />{STAGE_SHORT[s]} <span className="font-medium text-mute">{items.length}</span></span>
                    {value > 0 && <span className="text-[11px] font-semibold text-mute">{inr(value)}</span>}
                  </header>
                  <ul className="space-y-2">
                    {items.length === 0 ? <li className="rounded-xl border border-dashed border-line p-4 text-center text-xs text-mute">Nothing here</li>
                      : items.map((r) => <li key={r.lead.id}><LeadCard r={r} me={me} /></li>)}
                  </ul>
                </section>
              );
            })}
          </div>
          <p className="text-center text-[11px] text-mute">Swipe across stages. Open a lead to move it.</p>
        </>
      )}
    </div>
  );
}
