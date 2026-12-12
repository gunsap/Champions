import Link from "@/components/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { getMember, toFormValues } from "@/lib/members";
import { db, schema } from "@/db";
import { MemberForm } from "@/components/member-form";
import { Icon } from "@/components/icons";
import { LoginControls, CreateLogin } from "@/components/login-controls";

export default async function AdminEditMember({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireRole("admin");
  const r = await getMember(Number((await params).id));
  if (!r) notFound();
  const [u] = r.userId ? await db.select().from(schema.users).where(eq(schema.users.id, r.userId)).limit(1) : [];
  const locked = !!u?.lockedUntil && u.lockedUntil > new Date();
  const cats = (await db.select({ name: schema.categories.name }).from(schema.categories)).map((c) => c.name).sort();
  return (
    <div className="space-y-3">
      <Link href="/admin" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />Admin</Link>
      <h1 className="font-display text-[26px] font-extrabold">{r.fullName}</h1>
      <p className="-mt-2 text-sm text-mute">{r.memberCode}{r.userId ? "" : " · no login yet"}</p>
      <section className="card p-4">
        <h2 className="font-display text-[15px] font-bold">Login</h2>
        <p className="text-xs text-mute">{u ? `Mobile ${u.mobile} · ${!u.active ? "disabled" : locked ? "locked after wrong passwords" : u.mustChangePassword ? "must set a password at next sign-in" : "active"}` : "No login yet."}</p>
        {u
          ? <LoginControls userId={u.id} role={u.role} active={u.active} locked={locked} isMe={u.id === me.id} name={r.fullName} />
          : <CreateLogin memberId={r.id} name={r.fullName} hasMobile={/^\d{10}$/.test(r.mobile ?? "")} />}
      </section>
      <MemberForm v={toFormValues(r)} admin categories={cats} />
    </div>
  );
}
