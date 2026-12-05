import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { myLeads, leadCode, STAGE_LABEL, SOURCE_LABEL } from "@/lib/leads";
import { inr } from "@/lib/time";
import { Icon } from "@/components/icons";
import { Avatar } from "@/components/avatar";

export default async function MyLeads() {
  const user = await requireUser();
  const me = user.memberId;
  if (!me) return <div className="card p-6 text-sm text-mute">Your login is not linked to a member profile yet.</div>;
  const rows = await myLeads(me);
  const receiving = rows.filter((r) => r.lead.ownerMemberId === me);
  const given = rows.filter((r) => r.lead.ownerMemberId !== me);
  const value = receiving.reduce((a, r) => a + (r.lead.estimatedValue ?? 0), 0);
  const List = ({ items, mine }: { items: typeof rows; mine: boolean }) => (
    <ul className="space-y-2">
      {items.map(({ lead: l, owner, referrer }) => {
        const p = mine ? referrer : owner;
        return (
          <li key={l.id}><Link href={`/leads/${l.id}`} className="card block p-3.5">
            <div className="flex items-center justify-between text-[11px] text-mute"><span>{leadCode(l.id)} · {SOURCE_LABEL[l.source]}</span><span className="chip bg-good-soft text-good">{STAGE_LABEL[l.stage]}</span></div>
            <p className="mt-1 font-bold">{l.title}</p>
            <p className="text-sm text-mute">{l.customerName}{l.estimatedValue ? ` · ${inr(l.estimatedValue)}` : ""}</p>
            {p?.id && <p className="mt-2 flex items-center gap-2 text-xs text-mute"><Avatar memberId={p.id} name={p.name!} hasPhoto={!!p.photoAt} version={p.photoAt?.getTime()} size={22} radius={6} />{mine ? "From" : "For"} {p.name}</p>}
          </Link></li>
        );
      })}
    </ul>
  );
  return (
    <div className="space-y-3">
      <Link href="/business" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />My Business</Link>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-[26px] font-extrabold">My opportunities</h1>
        <Link href="/leads/new" className="btn btn-primary px-3 text-[13px]"><Icon name="plus" size={16} />New</Link>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div className="card p-2.5 text-center"><div className="font-display text-xl font-extrabold text-navy">{receiving.length}</div><div className="text-[11px] text-mute">For me</div></div>
        <div className="card p-2.5 text-center"><div className="font-display text-xl font-extrabold text-good">{given.length}</div><div className="text-[11px] text-mute">I referred</div></div>
        <div className="card p-2.5 text-center"><div className="font-display text-lg font-extrabold text-brand">{inr(value) || "₹0"}</div><div className="text-[11px] text-mute">Est. value</div></div>
      </div>
      {rows.length === 0 ? (
        <div className="card p-6 text-center text-sm text-mute">No opportunities yet. They come from one-to-one outcomes and Smart Matches, or add one with New.</div>
      ) : (
        <>
          {receiving.length > 0 && <><h2 className="font-display text-[15px] font-bold">Business for me</h2><List items={receiving} mine /></>}
          {given.length > 0 && <><h2 className="pt-1 font-display text-[15px] font-bold">Referrals I gave</h2><List items={given} mine={false} /></>}
        </>
      )}
      <p className="text-center text-xs text-mute">The full pipeline with stages, follow-ups and won/lost tracking arrives in the next update.</p>
    </div>
  );
}
