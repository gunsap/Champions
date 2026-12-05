import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { db, schema } from "@/db";
import { formatMobile } from "@/lib/members";
import { setRoleAction, resetPasswordAction, setActiveAction, createLoginAction } from "@/app/actions/admin";
import { Icon } from "@/components/icons";

const ROLE_LABEL = { admin: "Admin", leadership: "Head table", member: "Member" } as const;

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await requireRole("admin");
  const q = ((await searchParams).q ?? "").toLowerCase();
  const m = schema.members, u = schema.users;
  const rows = (await db.select({
    memberId: m.id, name: m.fullName, mobile: m.mobile, status: m.status,
    userId: u.id, role: u.role, active: u.active, must: u.mustChangePassword, last: u.lastLoginAt,
  }).from(m).leftJoin(u, eq(m.userId, u.id)).orderBy(asc(m.fullName)))
    .filter((r) => !q || r.name.toLowerCase().includes(q) || (r.mobile ?? "").includes(q));
  const hasPw = !!process.env.INITIAL_PASSWORD;
  return (
    <div className="space-y-3">
      <Link href="/admin" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />Admin</Link>
      <h1 className="font-display text-[26px] font-extrabold">Users and logins</h1>
      {!hasPw && <p className="rounded-xl bg-warn-soft p-3 text-sm text-warn">The starting password is not set on the server, so resets and new logins are disabled.</p>}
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
                <span className={`chip ${!r.active ? "bg-canvas text-mute" : r.must ? "bg-warn-soft text-warn" : "bg-good-soft text-good"}`}>{!r.active ? "Disabled" : r.must ? "Starting password" : "Active"}</span>
              ) : <span className="chip bg-brand-soft text-brand">No login</span>}
            </div>
            {r.userId ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <form action={setRoleAction} className="flex items-center gap-1.5">
                  <input type="hidden" name="userId" value={r.userId} />
                  <select name="role" defaultValue={r.role!} aria-label={`Role for ${r.name}`} className="field min-h-10 w-auto py-1.5 text-sm" disabled={r.userId === me.id}>
                    {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                  {r.userId !== me.id && <button className="btn btn-soft min-h-10 px-3 text-xs">Set</button>}
                </form>
                {hasPw && <form action={resetPasswordAction}><input type="hidden" name="userId" value={r.userId} /><button className="btn btn-soft min-h-10 px-3 text-xs">Reset password</button></form>}
                {r.userId !== me.id && <form action={setActiveAction}><input type="hidden" name="userId" value={r.userId} /><input type="hidden" name="active" value={String(!r.active)} /><button className="btn btn-soft min-h-10 px-3 text-xs">{r.active ? "Disable login" : "Enable login"}</button></form>}
              </div>
            ) : (
              <form action={createLoginAction} className="mt-3"><input type="hidden" name="memberId" value={r.memberId} />
                <button disabled={!hasPw || !r.mobile} className="btn btn-soft min-h-10 px-3 text-xs">Create login</button>
                <span className="ml-2 text-xs text-mute">Needs a 10-digit mobile not used by another login.</span></form>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
