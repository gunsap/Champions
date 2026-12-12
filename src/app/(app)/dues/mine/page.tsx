import Link from "@/components/link";
import { requireUser } from "@/lib/auth";
import { myOpenDues, fmtDate } from "@/lib/dues";
import { inr } from "@/lib/time";
import { Icon } from "@/components/icons";

export default async function MyDues() {
  const user = await requireUser();
  if (!user.memberId) return <div className="card p-6 text-sm text-mute">Your login is not linked to a member profile.</div>;
  const { rows, open, total } = await myOpenDues(user.memberId);
  const paid = rows.filter((r) => r.status === "paid").reverse();
  return (
    <div className="space-y-3">
      <Link href="/business" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />My Business</Link>
      <h1 className="font-display text-[26px] font-extrabold">My dues</h1>
      <div className="card p-4">
        <div className={`font-display text-3xl font-extrabold ${total ? "text-brand" : "text-good"}`}>{total ? inr(total) : "All paid"}</div>
        <div className="text-xs text-mute">{total ? "Pending. Pay the treasurer and they will mark it paid here." : "Nothing pending. Thank you!"}</div>
      </div>
      {open.length > 0 && (
        <ul className="card divide-y divide-line">
          {open.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 p-3.5">
              <div><div className="text-sm font-bold">{r.kind === "meeting_fee" ? `Meeting fee ${r.label}` : "Membership renewal"}</div>
                <div className={`text-xs ${r.status === "overdue" ? "text-brand" : "text-mute"}`}>{r.status === "overdue" ? "Overdue since" : "Due by"} {fmtDate(r.dueDate)}{r.paidAmount ? ` · ${inr(r.paidAmount)} paid` : ""}</div></div>
              <div className="font-display font-extrabold">{inr(r.balance)}</div>
            </li>
          ))}
        </ul>
      )}
      {paid.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-display text-[15px] font-bold text-mute">Paid</h2>
          <ul className="card divide-y divide-line">
            {paid.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 p-3.5">
                <div><div className="text-sm font-bold">{r.kind === "meeting_fee" ? `Meeting fee ${r.label}` : "Membership renewal"}</div><div className="text-xs text-mute">Paid {fmtDate(r.paidOn)}{r.paymentMode ? ` · ${r.paymentMode}` : ""}</div></div>
                <div className="font-display font-extrabold text-good">{inr(r.amount)}</div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
