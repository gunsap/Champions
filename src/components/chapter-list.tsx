import Link from "@/components/link";
import { and, eq, inArray } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/db";
import { listGives, listAsks, filterOptions } from "@/lib/gives-asks";
import { ItemCard } from "./item-card";
import { HelpButton } from "./help-button";
import { Tabs } from "./tabs";
import { Icon } from "./icons";

export type ListParams = { q?: string; industry?: string; category?: string; designation?: string };

/** Chapter-wide Give list or Ask list with search and filters. */
export async function ChapterList({ kind, sp }: { kind: "give" | "ask"; sp: ListParams }) {
  const user = await requireUser();
  const f = { q: sp.q, industry: sp.industry || undefined, category: sp.category || undefined, designation: sp.designation || undefined };
  const [items, opts] = await Promise.all([kind === "give" ? listGives(f) : listAsks(f), filterOptions(kind === "give" ? "gives" : "asks")]);
  const cr = schema.connectionRequests;
  const ids = items.map((i) => i.id);
  const sent = user.memberId && ids.length ? await db.select({ askId: cr.askId, giveId: cr.giveId }).from(cr)
    .where(and(eq(cr.fromMemberId, user.memberId), eq(cr.status, "pending"), inArray(kind === "give" ? cr.giveId : cr.askId, ids))) : [];
  const sentSet = new Set(sent.map((s) => (kind === "give" ? s.giveId : s.askId)));
  const filtered = !!(sp.q || f.industry || f.category || f.designation);
  const path = kind === "give" ? "/gives" : "/asks";
  const members = new Set(items.map((i) => i.memberId)).size;

  return (
    <div className="space-y-3">
      <Tabs active={path} items={[{ href: "/members", label: "Members" }, { href: "/gives", label: "Gives" }, { href: "/asks", label: "Asks" }]} />
      <div className="flex items-baseline justify-between">
        <h1 className="font-display text-[26px] font-extrabold">Chapter {kind === "give" ? "Gives" : "Asks"}</h1>
        <span className="text-xs text-mute">{items.length} from {members} members</span>
      </div>
      <form className="space-y-2" role="search">
        <label htmlFor="q" className="flex h-12 items-center gap-2 rounded-2xl border border-line bg-white px-3">
          <Icon name="search" size={18} className="text-mute" />
          <input id="q" name="q" defaultValue={sp.q ?? ""} placeholder="Keyword, member or company" className="h-full flex-1 bg-transparent outline-none" />
        </label>
        <details className="group" open={!!(f.industry || f.category || f.designation)}>
          <summary className="cursor-pointer list-none text-sm font-bold text-navy">Filters{(f.industry || f.category || f.designation) ? " (on)" : ""} <span className="text-mute group-open:hidden">+</span></summary>
          <div className="mt-2 grid grid-cols-1 gap-2">
            <select name="industry" defaultValue={f.industry ?? ""} aria-label="Industry" className="field">
              <option value="">Any industry</option>{opts.industries.map((x) => <option key={x}>{x}</option>)}
            </select>
            <select name="category" defaultValue={f.category ?? ""} aria-label="Business category" className="field">
              <option value="">Any business category</option>{opts.categories.map((x) => <option key={x}>{x}</option>)}
            </select>
            <select name="designation" defaultValue={f.designation ?? ""} aria-label="Target designation" className="field">
              <option value="">Any target designation</option>{opts.designations.map((x) => <option key={x}>{x}</option>)}
            </select>
          </div>
        </details>
        <div className="flex gap-2">
          <button className="btn btn-navy flex-1">Search</button>
          {filtered && <Link href={path} className="btn btn-soft">Clear</Link>}
        </div>
      </form>
      {items.length === 0 ? (
        <div className="card p-8 text-center text-sm text-mute">
          {filtered ? "Nothing matches that search." : `No ${kind === "give" ? "Gives" : "Asks"} published yet.`}
          <div className="mt-3"><Link href={kind === "give" ? "/business/gives/new" : "/business/asks/new"} className="font-bold text-brand">Add yours</Link></div>
        </div>
      ) : (
        <ul className="space-y-2">
          {items.map((it) => (
            <li key={it.id} id={`${kind}-${it.id}`}>
              <ItemCard kind={kind} item={it}
                footer={it.memberId === user.memberId
                  ? <Link href={`/business/${kind === "give" ? "gives" : "asks"}/${it.id}`} className="btn btn-soft w-full"><Icon name="edit" size={16} />Yours · Edit</Link>
                  : user.memberId ? <HelpButton kind={kind === "ask" ? "can_help" : "intro_request"} targetId={it.id} ownerName={it.memberName.split(" ")[0]} sent={sentSet.has(it.id)} /> : null} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
