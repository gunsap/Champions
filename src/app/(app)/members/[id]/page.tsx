import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser, isLeadership } from "@/lib/auth";
import { getMember, formatMobile } from "@/lib/members";
import { Avatar } from "@/components/avatar";
import { Icon } from "@/components/icons";

export default async function MemberProfile({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const id = Number((await params).id);
  const r = Number.isInteger(id) ? await getMember(id) : null;
  if (!r || (r.status !== "active" && !isLeadership(user))) notFound();
  const self = r.id === user.memberId;
  const lead = isLeadership(user);
  const mobile = r.mobile && (r.showMobile || lead || self) ? r.mobile : null;
  const email = r.email && (r.showEmail || lead || self) ? r.email : null;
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
              : <span className="btn btn-soft text-xs opacity-60" title="One-to-one booking arrives in phase 3">1-2-1 soon</span>}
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

      <section className="grid grid-cols-2 gap-2">
        <div className="card p-4"><div className="font-display text-[15px] font-bold">Gives</div><p className="mt-1 text-xs text-mute">Five Gives per member arrive in phase 2.</p></div>
        <div className="card p-4"><div className="font-display text-[15px] font-bold">Asks</div><p className="mt-1 text-xs text-mute">Five Asks per member arrive in phase 2.</p></div>
      </section>
      {lead && r.reviewFlags && <p className="rounded-xl bg-warn-soft p-3 text-sm text-warn"><b>Admin note:</b> {r.reviewFlags}</p>}
    </div>
  );
}
