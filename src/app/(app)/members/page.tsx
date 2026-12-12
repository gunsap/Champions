import Link from "@/components/link";
import { requireUser, isLeadership } from "@/lib/auth";
import { listMembers, categoriesInUse, formatMobile } from "@/lib/members";
import { Avatar } from "@/components/avatar";
import { Icon } from "@/components/icons";
import { Tabs } from "@/components/tabs";

export default async function MembersPage({ searchParams }: { searchParams: Promise<{ q?: string; cat?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const catId = sp.cat ? Number(sp.cat) : undefined;
  const [rows, cats] = await Promise.all([listMembers({ q: sp.q, categoryId: catId }), categoriesInUse()]);
  const total = cats.reduce((a, c) => a + c.n, 0);
  const lead = isLeadership(user);

  return (
    <div className="space-y-3">
      <Tabs active="/members" items={[{ href: "/members", label: "Members" }, { href: "/gives", label: "Gives" }, { href: "/asks", label: "Asks" }]} />
      <div className="flex items-baseline justify-between">
        <h1 className="font-display text-[26px] font-extrabold">Members</h1>
        <span className="text-xs text-mute">{total} members · {cats.length} categories</span>
      </div>
      <form className="flex gap-2" role="search">
        <label htmlFor="q" className="flex h-12 flex-1 items-center gap-2 rounded-2xl border border-line bg-white px-3">
          <Icon name="search" size={18} className="text-mute" />
          <input id="q" name="q" defaultValue={sp.q ?? ""} placeholder="Name, company or category" className="h-full flex-1 bg-transparent outline-none" />
        </label>
        <select name="cat" defaultValue={sp.cat ?? ""} aria-label="Category" className="field w-[38%]">
          <option value="">All categories</option>
          {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <button className="sr-only">Search</button>
      </form>
      {(sp.q || catId) && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-mute">{rows.length} found</span>
          <Link href="/members" className="font-semibold text-brand">Clear</Link>
        </div>
      )}
      {rows.length === 0 ? (
        <div className="card p-8 text-center text-mute">No members match that search.</div>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => {
            const canSeeMobile = r.mobile && (r.showMobile || lead || r.id === user.memberId);
            return (
              <li key={r.id} className="card flex items-center gap-3 p-3">
                <Link href={`/members/${r.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                  <Avatar memberId={r.id} name={r.fullName} hasPhoto={!!r.photoUpdatedAt} version={r.photoUpdatedAt?.getTime()} size={52} />
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-bold">{r.fullName}{r.chapterRole && <span className="chip ml-2 bg-brand-soft align-middle text-[10.5px] text-brand">{r.chapterRole}</span>}</span>
                    <span className="block truncate text-xs font-semibold text-brand">{r.category ?? "Category not set"}</span>
                    <span className="block truncate text-xs text-mute">{r.company ?? ""}</span>
                  </span>
                </Link>
                {canSeeMobile && (
                  <a href={`tel:+91${r.mobile}`} aria-label={`Call ${r.fullName}, ${formatMobile(r.mobile)}`} className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-canvas text-navy">
                    <Icon name="phone" size={18} />
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
