import Link from "@/components/link";
import { requireUser, isLeadership } from "@/lib/auth";
import { myMatches, chapterMatches, closedMatches, pendingIncoming } from "@/lib/match-queries";
import { slotCounts } from "@/lib/gives-asks";
import { getThresholds } from "@/lib/settings";
import { band } from "@/lib/match-core";
import { MatchCard } from "@/components/match-ui";
import { Tabs } from "@/components/tabs";
import { Icon } from "@/components/icons";

type SP = { tab?: string; band?: string };

export default async function MatchesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const t = await getThresholds();
  const lead = isLeadership(user);
  const me = user.memberId;
  const tab = sp.tab === "gives" || sp.tab === "chapter" || sp.tab === "closed" ? sp.tab : me ? "asks" : "chapter";
  const [forAsks, forGives, pending, slots] = me
    ? await Promise.all([myMatches(me, "asks", t.potential), myMatches(me, "gives", t.potential), pendingIncoming(me), slotCounts(me)])
    : [[], [], 0, null];
  let list = tab === "asks" ? forAsks : tab === "gives" ? forGives : tab === "chapter" && lead ? await chapterMatches(t.potential) : tab === "closed" && me ? await closedMatches(me) : [];
  const bands = { excellent: 0, strong: 0, potential: 0 } as Record<string, number>;
  for (const m of list) bands[band(m.score, t).key] = (bands[band(m.score, t).key] ?? 0) + 1;
  if (sp.band) list = list.filter((m) => band(m.score, t).key === sp.band);
  const href = (o: { band: string }) => `/matches?tab=${tab}${o.band ? `&band=${o.band}` : ""}`;
  const tabs = [
    ...(me ? [{ href: "/matches?tab=asks", label: "Help for me", count: forAsks.length }, { href: "/matches?tab=gives", label: "I can help", count: forGives.length }] : []),
    ...(lead ? [{ href: "/matches?tab=chapter", label: "Chapter" }] : []),
  ];
  const noItems = slots && slots.gives.active + slots.asks.active === 0;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-[26px] font-extrabold">Smart Matches</h1>
        {me && (
          <Link href="/matches/requests" className="btn btn-soft relative px-3 text-[13px]">
            <Icon name="link" size={16} />Requests
            {pending > 0 && <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-[11px] text-white">{pending}</span>}
          </Link>
        )}
      </div>
      {tabs.length > 1 && <Tabs active={`/matches?tab=${tab}`} items={tabs} />}
      <p className="text-sm text-mute">
        {tab === "asks" ? "Members whose Gives match your Asks." : tab === "gives" ? "Members whose Asks your Gives can help with." : tab === "chapter" ? "Every current Give–Ask match in the chapter." : "Matches you marked not relevant or closed."}
      </p>
      {tab !== "closed" && list.length + (sp.band ? 1 : 0) > 0 && (
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          <Link href={href({ band: "" })} className={`chip ${!sp.band ? "bg-navy text-white" : "bg-white text-mute border border-line"}`}>All</Link>
          {(["excellent", "strong", "potential"] as const).map((b) => (
            <Link key={b} href={href({ band: b })} className={`chip capitalize ${sp.band === b ? "bg-navy text-white" : "bg-white text-mute border border-line"}`}>{b} {bands[b] ? `· ${bands[b]}` : ""}</Link>
          ))}
        </div>
      )}
      {noItems ? (
        <div className="card p-6 text-center">
          <span className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-brand"><Icon name="spark" /></span>
          <p className="font-bold">Add your Gives and Asks to get matches</p>
          <p className="mt-1 text-sm text-mute">The app compares them with every other member&apos;s and shows the best fits here.</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Link href="/business/gives/new" className="btn btn-navy">Add a Give</Link>
            <Link href="/business/asks/new" className="btn btn-primary">Add an Ask</Link>
          </div>
        </div>
      ) : list.length === 0 ? (
        <div className="card p-6 text-center text-sm text-mute">
          {tab === "asks" ? <>No matches for your Asks yet. Adding keywords and an industry helps. <Link href="/business/asks" className="font-bold text-brand">My Asks</Link></>
            : tab === "gives" ? <>No Asks match your Gives yet. <Link href="/asks" className="font-bold text-brand">Browse all Asks</Link></>
            : "Nothing here yet."}
        </div>
      ) : (
        <ul className="space-y-2">{list.map((m) => <li key={m.id}><MatchCard m={m} viewer={tab === "chapter" ? null : me} t={t} /></li>)}</ul>
      )}
      {me && tab !== "closed" && <Link href="/matches?tab=closed" className="block pt-1 text-center text-xs font-semibold text-mute">Show closed and not relevant</Link>}
      <p className="text-center text-[11px] text-mute">Excellent {t.excellent}%+ · Strong {t.strong}%+ · Potential {t.potential}%+</p>
    </div>
  );
}
