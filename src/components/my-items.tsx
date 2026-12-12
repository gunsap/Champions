import Link from "@/components/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getMember } from "@/lib/members";
import { listGives, listAsks, MAX_ACTIVE } from "@/lib/gives-asks";
import { matchCountFor } from "@/lib/match-queries";
import { getThresholds } from "@/lib/settings";
import { ItemCard } from "./item-card";
import { ToggleActive } from "./toggle-active";
import { Icon } from "./icons";

/** My Gives / My Asks. The chapter admin can open another member's list with ?member=ID. */
export async function MyItems({ kind, memberParam }: { kind: "give" | "ask"; memberParam?: string }) {
  const user = await requireUser();
  const memberId = memberParam && user.role === "admin" ? Number(memberParam) : user.memberId;
  if (!memberId) {
    return <div className="card p-6 text-sm text-mute">Your login is not linked to a member profile, so you have no {kind === "give" ? "Gives" : "Asks"} of your own.</div>;
  }
  const member = await getMember(memberId);
  if (!member) notFound();
  const own = memberId === user.memberId;
  const t = await getThresholds();
  const items = kind === "give" ? await listGives({ memberId, includeInactive: true }) : await listAsks({ memberId, includeInactive: true });
  const active = items.filter((i) => i.active);
  const counts = await Promise.all(active.map((i) => matchCountFor(kind, i.id, t.potential)));
  const matchBy = new Map(active.map((i, n) => [i.id, counts[n]]));
  const helped = counts.filter((n) => n > 0).length;
  const free = MAX_ACTIVE - active.length;
  const word = kind === "give" ? "Gives" : "Asks";
  const base = kind === "give" ? "/business/gives" : "/business/asks";
  const q = own ? "" : `?member=${memberId}`;

  return (
    <div className="space-y-3">
      <Link href={own ? "/business" : `/members/${memberId}`} className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />{own ? "My Business" : member.fullName}</Link>
      <div className="flex items-end justify-between">
        <div>
          <h1 className="font-display text-[26px] font-extrabold">{own ? `My ${word}` : `${member.fullName.split(" ")[0]}'s ${word}`}</h1>
          <p className="text-sm text-mute">{kind === "give" ? "What you can offer other members." : "Introductions and referrals you want."}</p>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div className="card p-3"><div className="font-display text-2xl font-extrabold text-navy">{active.length}<span className="text-sm text-mute">/{MAX_ACTIVE}</span></div><div className="text-xs text-mute">Active</div></div>
        <div className="card p-3"><div className="font-display text-2xl font-extrabold text-good">{helped}</div><div className="text-xs text-mute">With matches</div></div>
        <div className="card p-3"><div className={`font-display text-2xl font-extrabold ${free ? "text-brand" : "text-mute"}`}>{free}</div><div className="text-xs text-mute">Slots free</div></div>
      </div>
      <div className="flex gap-1.5" aria-hidden="true">
        {Array.from({ length: MAX_ACTIVE }, (_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i < active.length ? "bg-brand" : "bg-line"}`} />)}
      </div>
      {free > 0 ? (
        <Link href={`${base}/new${q}`} className="btn btn-primary w-full"><Icon name="plus" size={18} />Add a {kind === "give" ? "Give" : "Ask"} ({free} left)</Link>
      ) : (
        <p className="rounded-xl bg-canvas p-3 text-center text-sm text-mute">All {MAX_ACTIVE} slots are in use. Edit one, or make one inactive to add another.</p>
      )}
      {items.length === 0 ? (
        <div className="card p-6 text-center">
          <p className="font-bold">No {word} yet</p>
          <p className="mt-1 text-sm text-mute">{kind === "give" ? "Add what you can offer, like introductions to people you know well. Smart Matches then finds members who need exactly that." : "Add the introductions you want most. Smart Matches then finds members who can help."}</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {items.map((it) => (
            <li key={it.id}>
              <ItemCard kind={kind} item={it} showOwner={false} matches={matchBy.get(it.id)}
                footer={<div className="flex gap-2">
                  <Link href={`${base}/${it.id}`} className="btn btn-soft flex-1"><Icon name="edit" size={16} />Edit</Link>
                  <ToggleActive kind={kind} id={it.id} active={it.active} />
                  {matchBy.get(it.id) ? <Link href={`/matches?tab=${kind === "give" ? "gives" : "asks"}`} className="btn btn-navy flex-1"><Icon name="match" size={16} />Matches</Link> : null}
                </div>} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
