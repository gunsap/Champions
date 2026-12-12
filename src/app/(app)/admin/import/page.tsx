import Link from "@/components/link";
import { requireRole } from "@/lib/auth";
import { Importer } from "./importer";
import { Icon } from "@/components/icons";

export default async function ImportPage() {
  await requireRole("admin");
  return (
    <div className="space-y-3">
      <Link href="/admin" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />Admin</Link>
      <h1 className="font-display text-[26px] font-extrabold">Bulk member import</h1>
      <p className="text-sm text-mute">Upload, check the preview, fix anything inline, then import. Nothing is saved until you press Import.</p>
      <Importer />
    </div>
  );
}
