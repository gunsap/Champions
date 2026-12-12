import Link from "@/components/link";
import { desc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/db";
import { markAllReadAction } from "@/app/actions/matches";
import { Icon, type IconName } from "@/components/icons";

const ICON: Record<string, IconName> = { match_new: "match", match_interest: "spark", request_can_help: "hand", request_intro: "send", request_accepted: "check", request_declined: "x",
  o2o_request: "cal", o2o_confirmed: "check", o2o_declined: "x", o2o_proposed: "cal", o2o_cancelled: "x", o2o_reminder: "bell", o2o_outcome: "edit", lead_created: "brief", lead_update: "brief", follow_up_due: "cal", announcement: "megaphone", story: "star" };

function ago(d: Date) {
  const s = (Date.now() - d.getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export default async function Notifications() {
  const user = await requireUser();
  if (!user.memberId) return <div className="card p-6 text-sm text-mute">Notifications appear once your login is linked to a member profile.</div>;
  const n = schema.notifications;
  const rows = await db.select().from(n).where(eq(n.memberId, user.memberId)).orderBy(desc(n.createdAt)).limit(80);
  const unread = rows.filter((r) => !r.readAt).length;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-[26px] font-extrabold">Notifications</h1>
        {unread > 0 && <form action={markAllReadAction}><button className="text-sm font-bold text-navy">Mark all read</button></form>}
      </div>
      {rows.length === 0 ? (
        <div className="card p-6 text-center text-sm text-mute">Nothing yet. New matches and connection requests will show here.</div>
      ) : (
        <ul className="card divide-y divide-line">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={r.link ?? "/"} className={`flex gap-3 p-3.5 ${r.readAt ? "" : "bg-brand-soft/40"}`}>
                <span className={`flex h-10 w-10 flex-none items-center justify-center rounded-xl ${r.readAt ? "bg-canvas text-mute" : "bg-brand text-white"}`}><Icon name={ICON[r.kind] ?? "bell"} size={18} /></span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-sm ${r.readAt ? "font-semibold" : "font-bold"}`}>{r.title}</span>
                  {r.body && <span className="block text-xs text-mute">{r.body}</span>}
                  <span className="mt-0.5 block text-[11px] text-mute">{ago(r.createdAt)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
