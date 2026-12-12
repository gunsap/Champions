import Link from "@/components/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getLead, canEditLead, leadCode } from "@/lib/leads";
import { Icon } from "@/components/icons";
import { EditLeadForm } from "./form";

export default async function EditLead({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const id = Number((await params).id);
  const row = Number.isInteger(id) ? await getLead(id) : null;
  if (!row || !canEditLead(user, row.lead)) notFound();
  const l = row.lead;
  return (
    <div className="space-y-3">
      <Link href={`/leads/${id}`} className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />{leadCode(id)}</Link>
      <h1 className="font-display text-[26px] font-extrabold">Edit lead</h1>
      <EditLeadForm v={{ id, title: l.title, customerName: l.customerName, contactPerson: l.contactPerson, mobile: l.mobile, email: l.email, industry: l.industry, category: l.category, description: l.description, remarks: l.remarks, estimatedValue: l.estimatedValue, probability: l.probability, expectedClosure: l.expectedClosure }} />
    </div>
  );
}
