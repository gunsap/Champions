import Link from "@/components/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getMember, toFormValues } from "@/lib/members";
import { MemberForm } from "@/components/member-form";
import { Icon } from "@/components/icons";

export default async function EditMyProfile() {
  const user = await requireUser();
  if (!user.memberId) redirect("/business");
  const r = await getMember(user.memberId);
  if (!r) redirect("/business");
  return (
    <div className="space-y-3">
      <Link href="/business" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />My Business</Link>
      <h1 className="font-display text-[26px] font-extrabold">Edit my profile</h1>
      <MemberForm v={toFormValues(r)} admin={user.role === "admin"} categories={[]} />
    </div>
  );
}
