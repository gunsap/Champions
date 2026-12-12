import Link from "@/components/link";
import { desc } from "drizzle-orm";
import { requireUser, isLeadership } from "@/lib/auth";
import { db, schema } from "@/db";
import { activeAnnouncements } from "@/lib/chapter";
import { AnnouncementForm } from "@/components/chapter-forms";
import { deleteAnnouncementAction } from "@/app/actions/chapter";
import { Icon } from "@/components/icons";
import { fmtDate } from "@/components/item-card";
import { istDay } from "@/lib/time";

export default async function Announcements() {
  const user = await requireUser();
  const lead = isLeadership(user);
  const an = schema.announcements;
  const list = lead ? await db.select().from(an).orderBy(desc(an.pinned), desc(an.createdAt)).limit(50) : await activeAnnouncements(50);
  const today = istDay(new Date());
  return (
    <div className="space-y-3">
      <Link href="/business" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />My Business</Link>
      <h1 className="font-display text-[26px] font-extrabold">Announcements</h1>
      {lead && <AnnouncementForm />}
      {list.length === 0 ? <p className="card p-4 text-sm text-mute">No announcements right now.</p> : (
        <ul className="space-y-2">{list.map((a) => {
          const expired = !!a.expiresOn && a.expiresOn < today;
          return (
            <li key={a.id} id={`a${a.id}`} className={`card p-4 ${expired ? "opacity-60" : ""}`}>
              <div className="flex items-start gap-3">
                <span className={`flex h-10 w-10 flex-none items-center justify-center rounded-xl ${a.pinned ? "bg-brand text-white" : "bg-canvas text-navy"}`}><Icon name="megaphone" size={19} /></span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-bold leading-snug">{a.title}</h2>
                  <p className="text-xs text-mute">{fmtDate(a.createdAt)}{a.pinned && " · Pinned"}{a.expiresOn && (expired ? " · Expired" : ` · Until ${fmtDate(a.expiresOn)}`)}</p>
                  {a.body && <p className="mt-1.5 whitespace-pre-line text-sm">{a.body}</p>}
                </div>
              </div>
              {lead && <form action={deleteAnnouncementAction} className="mt-2 text-right"><input type="hidden" name="id" value={a.id} /><button className="text-xs font-bold text-brand">Delete</button></form>}
            </li>
          );
        })}</ul>
      )}
    </div>
  );
}
