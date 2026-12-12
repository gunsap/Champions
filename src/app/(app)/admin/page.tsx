import Link from "@/components/link";
import { isNull, isNotNull, sql, eq, and } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { db, schema } from "@/db";
import { Avatar } from "@/components/avatar";
import { Icon } from "@/components/icons";

export default async function AdminHome() {
  await requireRole("admin");
  const m = schema.members;
  const [s] = await db.select({
    active: sql<number>`count(*) filter (where ${m.status}='active')::int`,
    inactive: sql<number>`count(*) filter (where ${m.status}='inactive')::int`,
    noPhoto: sql<number>`count(*) filter (where ${m.photoUpdatedAt} is null and ${m.status}='active')::int`,
    noLogin: sql<number>`count(*) filter (where ${m.userId} is null and ${m.status}='active')::int`,
    flagged: sql<number>`count(*) filter (where ${m.reviewFlags} is not null and ${m.status}='active')::int`,
  }).from(m);
  const flagged = await db.select({ id: m.id, fullName: m.fullName, flags: m.reviewFlags, v: m.photoUpdatedAt })
    .from(m).where(and(isNotNull(m.reviewFlags), eq(m.status, "active"))).orderBy(m.fullName);
  const noPhoto = await db.select({ id: m.id, fullName: m.fullName }).from(m).where(and(isNull(m.photoUpdatedAt), eq(m.status, "active")));
  const tiles: [string, number, string][] = [["Active members", s.active, "/members"], ["Need review", s.flagged, "#review"], ["No photo", s.noPhoto, "/admin/photos"], ["No login", s.noLogin, "/admin/users"]];
  return (
    <div className="space-y-3">
      <Link href="/business" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />My Business</Link>
      <h1 className="font-display text-[26px] font-extrabold">Admin</h1>
      <div className="grid grid-cols-2 gap-2">
        {tiles.map(([t, n, h]) => <Link key={t} href={h} className="card p-3"><div className={`font-display text-2xl font-extrabold ${n && t !== "Active members" ? "text-brand" : "text-navy"}`}>{n}</div><div className="text-xs text-mute">{t}</div></Link>)}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Link href="/admin/import" className="btn btn-navy"><Icon name="upload" size={18} />Bulk import</Link>
        <Link href="/admin/members/new" className="btn btn-soft"><Icon name="plus" size={18} />Add member</Link>
        <Link href="/admin/photos" className="btn btn-soft"><Icon name="image" size={18} />Photos</Link>
        <Link href="/admin/users" className="btn btn-soft"><Icon name="key" size={18} />Logins</Link>
        <Link href="/admin/matching" className="btn btn-soft"><Icon name="match" size={18} />Smart matching</Link>
        <Link href="/dues" className="btn btn-soft"><Icon name="rupee" size={18} />Dues</Link>
      </div>
      <section id="review" className="card">
        <h2 className="p-4 pb-2 font-display text-[15px] font-bold">Records to review ({flagged.length})</h2>
        {flagged.length === 0 ? <p className="px-4 pb-4 text-sm text-mute">Nothing to review.</p> : (
          <ul className="divide-y divide-line">
            {flagged.map((f) => (
              <li key={f.id}><Link href={`/admin/members/${f.id}`} className="flex items-start gap-3 p-3.5">
                <Avatar memberId={f.id} name={f.fullName} hasPhoto={!!f.v} version={f.v?.getTime()} size={40} />
                <span className="min-w-0 flex-1"><span className="block text-sm font-bold">{f.fullName}</span><span className="block text-xs text-warn">{f.flags}</span></span>
                <Icon name="chev" size={18} className="mt-2 text-mute" />
              </Link></li>
            ))}
          </ul>
        )}
      </section>
      {noPhoto.length > 0 && (
        <section className="card p-4">
          <h2 className="font-display text-[15px] font-bold">Missing photos ({noPhoto.length})</h2>
          <p className="mt-1 text-sm text-mute">{noPhoto.map((n) => n.fullName).join(", ")}</p>
        </section>
      )}
      <p className="text-center text-xs text-mute">{s.inactive} inactive members are hidden from the directory.</p>
    </div>
  );
}
