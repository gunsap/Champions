import Link from "@/components/link";
import { Avatar } from "./avatar";
import { Icon } from "./icons";

export type CardItem = {
  id: number; title: string; description: string | null; industry: string | null; targetDesignation: string | null;
  geography: string | null; keywords: string | null; active: boolean;
  memberId: number; memberName: string; memberCategory: string | null; memberCompany: string | null; memberPhotoAt: Date | null;
  priority?: "high" | "medium" | "low"; requiredBy?: string | null; assistanceType?: string | null;
  targetCompany?: string | null; targetCompanyType?: string | null;
};

const PRI = { high: "bg-brand-soft text-brand", medium: "bg-canvas text-mute", low: "bg-canvas text-mute" } as const;

export function fmtDate(d: string | Date | null | undefined) {
  if (!d) return "";
  const dt = typeof d === "string" ? new Date(d + (d.length === 10 ? "T00:00:00" : "")) : d;
  return dt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: dt.getFullYear() !== new Date().getFullYear() ? "numeric" : undefined });
}

export function ItemCard({ kind, item, showOwner = true, href, footer, matches }: {
  kind: "give" | "ask"; item: CardItem; showOwner?: boolean; href?: string; footer?: React.ReactNode; matches?: number;
}) {
  const tags = (item.keywords ?? "").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 5);
  const target = kind === "give" ? item.targetCompanyType : item.targetCompany;
  const body = (
    <>
      <div className="flex items-start gap-2">
        <span className={`mt-0.5 flex h-7 w-7 flex-none items-center justify-center rounded-lg ${kind === "give" ? "bg-good-soft text-good" : "bg-brand-soft text-brand"}`}>
          <Icon name={kind === "give" ? "hand" : "search"} size={15} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-bold leading-snug">{item.title}</h3>
          {item.description && <p className="mt-1 line-clamp-3 text-sm text-mute">{item.description}</p>}
        </div>
        {!item.active && <span className="chip bg-canvas text-mute">Inactive</span>}
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {item.priority === "high" && <span className={`chip ${PRI.high}`}>High priority</span>}
        {item.industry && <span className="chip bg-[#EAF0FB] text-navy">{item.industry}</span>}
        {item.targetDesignation && <span className="chip bg-canvas text-ink"><Icon name="users" size={12} className="mr-1" />{item.targetDesignation}</span>}
        {target && <span className="chip bg-canvas text-ink">{target}</span>}
        {item.geography && <span className="chip bg-canvas text-ink"><Icon name="pin" size={12} className="mr-1" />{item.geography}</span>}
        {item.requiredBy && <span className="chip bg-warn-soft text-warn">By {fmtDate(item.requiredBy)}</span>}
        {tags.map((t) => <span key={t} className="chip border border-line bg-white font-medium text-mute">#{t}</span>)}
      </div>
      {matches ? <p className="mt-2 flex items-center gap-1 text-xs font-bold text-good"><Icon name="match" size={14} />{matches} {matches === 1 ? "match" : "matches"}</p> : null}
    </>
  );
  return (
    <article className="card p-3.5">
      {showOwner && (
        <Link href={`/members/${item.memberId}`} className="mb-2.5 flex items-center gap-2.5">
          <Avatar memberId={item.memberId} name={item.memberName} hasPhoto={!!item.memberPhotoAt} version={item.memberPhotoAt?.getTime()} size={36} radius={10} />
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-sm font-bold">{item.memberName}</span>
            <span className="block truncate text-[11.5px] text-mute">{[item.memberCategory, item.memberCompany].filter(Boolean).join(" · ")}</span>
          </span>
        </Link>
      )}
      {href ? <Link href={href} className="block">{body}</Link> : body}
      {footer && <div className="mt-3 border-t border-line pt-3">{footer}</div>}
    </article>
  );
}
