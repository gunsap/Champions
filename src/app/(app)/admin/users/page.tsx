import Link from "@/components/link";
import { asc, eq } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { db, schema } from "@/db";
import { formatMobile } from "@/lib/members";
import { Icon } from "@/components/icons";
import { LoginControls, CreateLogin } from "@/components/login-controls";

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await requireRole("admin");
  const q = ((await searchParams).q ?? "").toLowerCase();
  const m = schema.members, u = schema.users;
  const rows = (await db.select({
    memberId: m.id, name: m.fullName, mobile: m.mobile, status: m.status,
    userId: u.id, role: u.role, active: u.active, must: u.mustChangePassword, last: u.lastLoginAt, lockedUntil: u.lockedUntil,
  }).from(m).leftJoin(u, eq(m.userId, u.id)).orderBy(asc(m.fullName)))
    .filter((r) => !q || r.name.toLowerCase().includes(q) || (r.mobile ?? "").includes(q));
  const now = new Date();
  return (
    <div className="space-y-3">
      <Link href="/admin" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />Admin</Link>
      <h1 className="font-display text-[26px] font-extrabold">Users and logins</h1>
      <p className="text-sm text-mute">Reset password and Create login give you a one-time password to send the member. They choose their own at the next sign-in.</p>
      <form><input name="q" defaultValue={q} placeholder="Search name or mobile" aria-label="Search users" className="field" /></form>
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.memberId} className="card p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <Link href={`/admin/members/${r.memberId}`} className="block truncate font-bold">{r.name}</Link>
                <div className="text-xs text-mute">{formatMobile(r.mobile) || "No mobile"}{r.last ? ` · last in ${r.last.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : r.userId ? " · never signed in" : ""}</div>
              </div>
              {r.userId ? (
                <span className={`chip ${!r.active ? "bg-canvas text-mute" : r.lockedUntil && r.lockedUntil > now ? "bg-brand-soft text-brand" : r.must ? "bg-warn-soft text-warn" : "bg-good-soft text-good"}`}>{!r.active ? "Disabled" : r.lockedUntil && r.lockedUntil > now ? "Locked" : r.must ? "Must set password" : "Active"}</span>
              ) : <span className="chip bg-brand-soft text-brand">No login</span>}
            </div>
            {r.userId
              ? <LoginControls userId={r.userId} role={r.role!} active={!!r.active} locked={!!r.lockedUntil && r.lockedUntil > now} isMe={r.userId === me.id} name={r.name} />
              : <CreateLogin memberId={r.memberId} name={r.name} hasMobile={/^\d{10}$/.test(r.mobile ?? "")} />}
          </li>
        ))}
      </ul>
    </div>
  );
}
