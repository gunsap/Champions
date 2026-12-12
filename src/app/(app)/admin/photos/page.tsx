import Link from "@/components/link";
import { asc, eq } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { db, schema } from "@/db";
import { PhotoMapper } from "./mapper";
import { Icon } from "@/components/icons";

export default async function PhotosPage() {
  await requireRole("admin");
  const m = schema.members;
  const rows = await db.select({ id: m.id, code: m.memberCode, name: m.fullName, mobile: m.mobile, v: m.photoUpdatedAt })
    .from(m).where(eq(m.status, "active")).orderBy(asc(m.fullName));
  const missing = rows.filter((r) => !r.v);
  return (
    <div className="space-y-3">
      <Link href="/admin" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />Admin</Link>
      <h1 className="font-display text-[26px] font-extrabold">Photo mapping</h1>
      <p className="text-sm text-mute">{missing.length === 0 ? "Every active member has a photo." : `${missing.length} members have no photo: ${missing.map((x) => x.name).join(", ")}.`}</p>
      <PhotoMapper members={rows.map((r) => ({ id: r.id, code: r.code, name: r.name, mobile: r.mobile, hasPhoto: !!r.v }))} />
    </div>
  );
}
