import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getMember, toFormValues } from "@/lib/members";
import { db, schema } from "@/db";
import { MemberForm } from "@/components/member-form";
import { Icon } from "@/components/icons";

export default async function AdminEditMember({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("admin");
  const r = await getMember(Number((await params).id));
  if (!r) notFound();
  const cats = (await db.select({ name: schema.categories.name }).from(schema.categories)).map((c) => c.name).sort();
  return (
    <div className="space-y-3">
      <Link href="/admin" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />Admin</Link>
      <h1 className="font-display text-[26px] font-extrabold">{r.fullName}</h1>
      <p className="-mt-2 text-sm text-mute">{r.memberCode}{r.userId ? "" : " · no login yet"}</p>
      <MemberForm v={toFormValues(r)} admin categories={cats} />
    </div>
  );
}
