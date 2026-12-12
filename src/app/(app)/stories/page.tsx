import Link from "@/components/link";
import { desc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { requireUser, isLeadership } from "@/lib/auth";
import { db, schema } from "@/db";
import { deleteStoryAction } from "@/app/actions/chapter";
import { Avatar } from "@/components/avatar";
import { Icon } from "@/components/icons";
import { fmtDate } from "@/components/item-card";
import { inr } from "@/lib/time";

export default async function Stories() {
  const user = await requireUser();
  const lead = isLeadership(user);
  const s = schema.successStories;
  const ref = alias(schema.members, "ref"), rec = alias(schema.members, "rec");
  const rows = await db.select({ s, refName: ref.fullName, refPhoto: ref.photoUpdatedAt, recName: rec.fullName, recPhoto: rec.photoUpdatedAt })
    .from(s).innerJoin(ref, eq(s.referringMemberId, ref.id)).innerJoin(rec, eq(s.receivingMemberId, rec.id))
    .orderBy(desc(s.storyDate), desc(s.id)).limit(60);
  const [tot] = await db.select({ n: sql<number>`count(*)::int`, v: sql<number>`coalesce(sum(${s.businessValue}),0)::float8` }).from(s);
  return (
    <div className="space-y-3">
      <Link href="/business" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />My Business</Link>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-[26px] font-extrabold">Success stories</h1>
        {user.memberId || lead ? <Link href="/stories/new" className="btn btn-primary px-3 text-[13px]"><Icon name="plus" size={16} />Share</Link> : null}
      </div>
      {tot.n > 0 && <p className="text-sm text-mute"><b className="text-ink">{tot.n}</b> {tot.n === 1 ? "story" : "stories"} · <b className="text-good">{inr(tot.v)}</b> of business shared between members</p>}
      {rows.length === 0 ? (
        <div className="card p-4 text-sm text-mute">No stories yet. When a referral turns into business, open the won lead and tap <b>Share as success story</b>, or use Share above.</div>
      ) : (
        <ul className="space-y-3">{rows.map(({ s: x, refName, refPhoto, recName, recPhoto }) => (
          <li key={x.id} id={`s${x.id}`} className="card scroll-mt-20 p-4">
            <div className="flex items-center gap-2">
              <Avatar memberId={x.referringMemberId} name={refName} hasPhoto={!!refPhoto} version={refPhoto?.getTime()} size={40} radius={12} />
              <Icon name="send" size={16} className="text-mute" />
              <Avatar memberId={x.receivingMemberId} name={recName} hasPhoto={!!recPhoto} version={recPhoto?.getTime()} size={40} radius={12} />
              <span className="ml-auto text-right">{x.businessValue != null && <span className="block font-display text-lg font-extrabold text-good">{inr(x.businessValue)}</span>}<span className="block text-xs text-mute">{fmtDate(x.storyDate)}</span></span>
            </div>
            <h2 className="mt-2 font-display text-[17px] font-extrabold leading-snug">{x.title}</h2>
            <p className="text-xs text-mute"><Link href={`/members/${x.referringMemberId}`} className="font-semibold text-navy">{refName}</Link> referred <Link href={`/members/${x.receivingMemberId}`} className="font-semibold text-navy">{recName}</Link> · Customer: {x.customer}</p>
            {x.description && <p className="mt-2 whitespace-pre-line text-sm">{x.description}</p>}
            {(lead || x.createdByMemberId === user.memberId) && (
              <form action={deleteStoryAction} className="mt-2 text-right"><input type="hidden" name="id" value={x.id} /><button className="text-xs font-bold text-brand">Remove</button></form>
            )}
          </li>
        ))}</ul>
      )}
    </div>
  );
}
