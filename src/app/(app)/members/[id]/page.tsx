import Link from "@/components/link";
import { notFound } from "next/navigation";
import { requireUser, isLeadership } from "@/lib/auth";
import { getMember, formatMobile } from "@/lib/members";
import { Avatar } from "@/components/avatar";
import { Icon } from "@/components/icons";
import { listGives, listAsks } from "@/lib/gives-asks";
import { ItemCard } from "@/components/item-card";
import { HelpButton } from "@/components/help-button";
import { db, schema } from "@/db";
import { and, eq } from "drizzle-orm";

export default async function MemberProfile({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const id = Number((await params).id);
  const r = Number.isInteger(id) ? await getMember(id) : null;
  if (!r || (r.status !== "active" && !isLeadership(user))) notFound();
  const self = r.id === user.memberId;
  const lead = isLeadership(user);
  const mobile = r.mobile && (r.showMobile || lead || self) ? r.mobile : null;
  const email = r.email && (r.showEmail || lead || self) ? r.email : null;
  const [gives, asks] = await Promise.all([listGives({ memberId: r.id }), listAsks({ memberId: r.id })]);
  const cr = schema.connectionRequests;
  const sent = user.memberId && !self ? await db.select({ askId: cr.askId, giveId: cr.giveId, kind: cr.kind }).from(cr)
    .where(and(eq(cr.fromMemberId, user.memberId), eq(cr.toMemberId, r.id), eq(cr.status, "pending"))) : [];
  const sentAsk = new Set(sent.filter((x) => x.kind === "can_help").map((x) => x.askId));
  const sentGive = new Set(sent.filter((x) => x.kind === "intro_request").map((x) => x.giveId));
  const manage = self || user.role === "admin";
  const site = r.website ? (r.website.startsWith("http") ? r.website : `https://${r.website}`) : null;
  const facts: [string, string | null][] = [
    ["Designation", r.designation], ["Location", r.location],
    ["Years in business", r.yearsInBusiness != null ? String(r.yearsInBusiness) : null],
    ["Preferred referrals", r.preferredReferrals], ["Products and services", r.productsServices],
  ];

  return (
    <div className="space-y-3">
      <Link href="/members" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />Members</Link>
      <section className="card overflow-hidden">
        <div className="h-16 bg-navy" />
        <div className="-mt-10 px-4 pb-4">
          <div className="flex items-end justify-between">
            <div className="rounded-[22px] border-4 border-white bg-white">
              <Avatar memberId={r.id} name={r.fullName} hasPhoto={!!r.photoUpdatedAt} version={r.photoUpdatedAt?.getTime()} size={88} radius={18} />
            </div>
            <div className="flex gap-1.5 pb-1">
              {r.chapterRole && <span className="chip bg-brand-soft text-brand">{r.chapterRole}</span>}
              {r.status !== "active" && <span className="chip bg-canvas text-mute">Inactive</span>}
            </div>
          </div>
          <h1 className="mt-2 font-display text-[22px] font-extrabold leading-tight">{r.fullName}</h1>
          <p className="text-sm font-bold text-brand">{r.category ?? "Category not set"}</p>
          <p className="text-sm text-mute">{r.company}</p>
          {r.description && <p className="mt-3 text-[15px]">{r.description}</p>}
          <div className="mt-4 grid grid-cols-3 gap-2">
            {mobile ? <a href={`tel:+91${mobile}`} className="btn btn-soft"><Icon name="phone" size={17} />Call</a> : <span className="btn btn-soft opacity-50">No number</span>}
            {mobile ? <a href={`https://wa.me/91${mobile}`} target="_blank" rel="noopener noreferrer" className="btn btn-soft"><Icon name="whatsapp" size={17} />WhatsApp</a> : <span className="btn btn-soft opacity-50">WhatsApp</span>}
            {self ? <Link href="/business/profile" className="btn btn-primary"><Icon name="edit" size={17} />Edit</Link>
              : user.memberId ? <Link href={`/one-to-one/new?with=${r.id}`} className="btn btn-primary"><Icon name="cal" size={17} />1-2-1</Link> : <span />}
          </div>
        </div>
      </section>

      <section className="card divide-y divide-line">
        {mobile && <div className="flex items-center gap-3 p-4"><Icon name="phone" size={18} className="text-mute" /><span>{formatMobile(mobile)}</span></div>}
        {email && <a href={`mailto:${email}`} className="flex items-center gap-3 p-4"><Icon name="mail" size={18} className="text-mute" /><span className="break-all">{email}</span></a>}
        {site && <a href={site} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 p-4"><Icon name="globe" size={18} className="text-mute" /><span className="break-all">{r.website}</span></a>}
        {facts.filter(([, v]) => v).map(([k, v]) => (
          <div key={k} className="p-4"><div className="text-xs font-semibold text-mute">{k}</div><div className="mt-0.5 whitespace-pre-line">{v}</div></div>
        ))}
        {!mobile && !email && !site && facts.every(([, v]) => !v) && <p className="p-4 text-sm text-mute">{self ? "Add your business details so members know how to refer you." : "This member has not added more details yet."}</p>}
      </section>

      <nav className="grid grid-cols-2 gap-2">
        <a href="#gives" className="card flex items-center gap-2 p-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-good-soft text-good"><Icon name="hand" size={18} /></span><span><b className="block font-display text-lg leading-none">{gives.length}</b><span className="text-xs text-mute">Gives</span></span></a>
        <a href="#asks" className="card flex items-center gap-2 p-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand"><Icon name="search" size={18} /></span><span><b className="block font-display text-lg leading-none">{asks.length}</b><span className="text-xs text-mute">Asks</span></span></a>
      </nav>
      {(["give", "ask"] as const).map((kind) => {
        const items = kind === "give" ? gives : asks;
        const word = kind === "give" ? "Gives" : "Asks";
        const manageHref = `/business/${kind}s${self ? "" : `?member=${r.id}`}`;
        return (
          <section key={kind} id={`${kind}s`} className="scroll-mt-24 space-y-2">
            <div className="flex items-center justify-between pt-1">
              <h2 className="font-display text-[17px] font-extrabold">{word}</h2>
              {manage && <Link href={manageHref} className="text-sm font-bold text-brand">Manage</Link>}
            </div>
            {items.length === 0 ? (
              <p className="card p-4 text-sm text-mute">{self ? <>You have no active {word}. <Link href={`/business/${kind}s/new`} className="font-bold text-brand">Add one</Link></> : `No active ${word} yet.`}</p>
            ) : items.map((it) => (
              <ItemCard key={it.id} kind={kind} item={it} showOwner={false}
                footer={!self && user.memberId ? <HelpButton kind={kind === "ask" ? "can_help" : "intro_request"} targetId={it.id} ownerName={r.fullName.split(" ")[0]} sent={kind === "ask" ? sentAsk.has(it.id) : sentGive.has(it.id)} /> : undefined} />
            ))}
          </section>
        );
      })}
      {lead && r.reviewFlags && <p className="rounded-xl bg-warn-soft p-3 text-sm text-warn"><b>Admin note:</b> {r.reviewFlags}</p>}
    </div>
  );
}
