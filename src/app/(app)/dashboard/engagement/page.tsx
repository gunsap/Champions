import Link from "@/components/link";
import { requireUser, isLeadership } from "@/lib/auth";
import { engagementScores } from "@/lib/analytics";
import { Avatar } from "@/components/avatar";
import { Icon } from "@/components/icons";

export default async function EngagementPage() {
  const user = await requireUser();
  const lead = isLeadership(user);
  const all = lead ? await engagementScores() : [];
  const mine = user.memberId ? (lead ? all.find((x) => x.memberId === user.memberId) : (await engagementScores(user.memberId))[0]) : undefined;
  return (
    <div className="space-y-3">
      <Link href="/dashboard" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />Dashboard</Link>
      <h1 className="font-display text-[26px] font-extrabold">Engagement score</h1>
      <p className="text-sm text-mute">Out of 100, from meaningful activity in the last 90 days. It never counts rupees, so every member can score well by helping, meeting and following up.</p>
      {mine && (
        <section className="card p-4">
          <div className="flex items-baseline justify-between"><h2 className="font-display text-[15px] font-bold">Your score</h2><span className="font-display text-3xl font-extrabold text-brand">{mine.total}</span></div>
          <ul className="mt-3 space-y-2.5">
            {mine.parts.map((q) => (
              <li key={q.key}>
                <div className="flex justify-between text-sm"><span className="font-semibold">{q.label}</span><span><b>{q.score}</b><span className="text-mute">/{q.max}</span></span></div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-navy" style={{ width: `${(q.score / q.max) * 100}%` }} /></div>
                <div className="mt-0.5 text-[11px] text-mute">{q.detail}</div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {lead && (
        <section className="card">
          <h2 className="p-4 pb-2 font-display text-[15px] font-bold">All members</h2>
          <ol className="divide-y divide-line">
            {all.map((e) => (
              <li key={e.memberId} className="flex items-center gap-3 px-4 py-2.5">
                <Avatar memberId={e.memberId} name={e.name} hasPhoto={!!e.photoAt} version={e.photoAt ? new Date(e.photoAt).getTime() : undefined} size={30} radius={8} />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{e.name}</span>
                <span className="h-1.5 w-20 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-brand" style={{ width: `${e.total}%` }} /></span>
                <span className="w-8 text-right font-display font-bold">{e.total}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      <section className="card p-4 text-sm text-mute">
        <h2 className="mb-1 font-display text-[15px] font-bold text-ink">How it&apos;s worked out</h2>
        Profile completeness up to 15 · active Gives and Asks 2 each, up to 20 · help offers, requests and replies 3 each, up to 15 · completed one-to-ones 5 each, up to 20 · share of follow-ups done on time, up to 10 (5 when none are due) · referrals given 5 each, up to 15 · a success story 5.
      </section>
    </div>
  );
}
