import Link from "@/components/link";
import { requireRole } from "@/lib/auth";
import { createMemberAction } from "@/app/actions/admin";
import { Icon } from "@/components/icons";

export default async function NewMember() {
  await requireRole("admin");
  return (
    <div className="space-y-3">
      <Link href="/admin" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />Admin</Link>
      <h1 className="font-display text-[26px] font-extrabold">Add a member</h1>
      <form action={createMemberAction} className="card space-y-4 p-4">
        <div><label htmlFor="fullName" className="label">Full name</label><input id="fullName" name="fullName" className="field" required /></div>
        <div><label htmlFor="mobile" className="label">Mobile number</label><input id="mobile" name="mobile" inputMode="tel" className="field" required /></div>
        <div><label htmlFor="category" className="label">Business category</label><input id="category" name="category" className="field" /></div>
        <div><label htmlFor="company" className="label">Company</label><input id="company" name="company" className="field" /></div>
        <p className="text-xs text-mute">A login is created with the chapter&apos;s starting password. You can add a photo and other details on the next screen.</p>
        <button className="btn btn-primary w-full">Add member</button>
      </form>
    </div>
  );
}
