import Link from "@/components/link";
import { asc, eq } from "drizzle-orm";
import { requireUser, isLeadership, canManageDues } from "@/lib/auth";
import { db, schema } from "@/db";
import { listDues, summarise, recentPayments, getDueSettings, nearbyQuarters, quarterOf, fmtDate, KIND_LABEL, type DueRow } from "@/lib/dues";
import { undoPaymentAction } from "@/app/actions/dues";
import { inr, istDay } from "@/lib/time";
import { Avatar } from "@/components/avatar";
import { Icon } from "@/components/icons";
import { Tabs } from "@/components/tabs";
import { RaiseFeeForm, RenewalForm, FeeSettingsForm, PaymentForm, RemoveDue } from "@/components/dues-forms";

type Search = { tab?: string; kind?: string; q?: string };

const STATUS = {
  overdue: ["Overdue", "bg-brand-soft text-brand"],
  partial: ["Part paid", "bg-warn-soft text-warn"],
  due: ["Due", "bg-canvas text-ink"],
  paid: ["Paid", "bg-good-soft text-good"],
} as const;

function reminder(r: DueRow) {
  const text = `Hi ${r.fullName}, a gentle reminder from the Champions treasurer: your ${r.kind === "meeting_fee" ? `meeting fee for ${r.label}` : "membership renewal"} of ${inr(r.balance)} ${r.status === "overdue" ? "was due on" : "is due by"} ${fmtDate(r.dueDate)}. Thank you!`;
  return `https://wa.me/91${r.mobile}?text=${encodeURIComponent(text)}`;
}

function DueItem({ r, manage, today }: { r: DueRow; manage: boolean; today: string }) {
  const [label, tone] = STATUS[r.status];
  return (
    <li className="card p-3.5">
      <div className="flex items-start gap-3">
        <Avatar memberId={r.memberId} name={r.fullName} hasPhoto={!!r.photoAt} version={r.photoAt?.getTime()} size={40} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <Link href={`/members/${r.memberId}`} className="truncate text-sm font-bold">{r.fullName}</Link>
            <span className="font-display text-[15px] font-extrabold">{inr(r.balance)}</span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-mute">
            <span className={`chip ${tone}`}>{label}</span>
            <span>{r.kind === "meeting_fee" ? `Meeting fee ${r.label}` : "Renewal"} · due {fmtDate(r.dueDate)}</span>
            {r.paidAmount > 0 && <span>· {inr(r.paidAmount)} of {inr(r.amount)} paid</span>}
            {r.memberStatus === "inactive" && <span>· inactive member</span>}
          </div>
          {r.notes && <p className="mt-1 text-xs text-mute">{r.notes}</p>}
        </div>
      </div>
      {manage && (
        <div className="mt-2 flex flex-wrap items-start gap-2 pl-[52px]">
          <div className="contents"><PaymentForm id={r.id} balance={r.balance} today={today} name={r.fullName} /></div>
          {r.mobile && /^\d{10}$/.test(r.mobile) && <a href={reminder(r)} target="_blank" rel="noreferrer" className="btn btn-soft min-h-10 px-3 text-xs"><Icon name="whatsapp" size={16} />Remind</a>}
          {r.paidAmount === 0 && <RemoveDue id={r.id} label={`${r.fullName}'s ${r.kind === "meeting_fee" ? `${r.label} fee` : "renewal"}`} />}
        </div>
      )}
    </li>
  );
}

export default async function DuesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requireUser();
  if (!isLeadership(user)) return (
    <div className="card space-y-2 p-6 text-sm text-mute">
      <p>Chapter dues are managed by the treasurer.</p>
      <Link href="/dues/mine" className="btn btn-soft">See my dues</Link>
    </div>
  );
  const manage = canManageDues(user);
  const sp = await searchParams;
  const tab = sp.tab === "paid" || (sp.tab === "setup" && manage) || sp.tab === "members" ? sp.tab : "pending";
  const kind = sp.kind === "meeting_fee" || sp.kind === "renewal" ? sp.kind : undefined;
  const q = (sp.q ?? "").trim().toLowerCase();
  const today = istDay(new Date());
  const all = await listDues();
  const s = summarise(all);
  const rows = all.filter((r) => (!kind || r.kind === kind) && (!q || r.fullName.toLowerCase().includes(q)));
  const open = rows.filter((r) => r.status !== "paid");
  const overdue = open.filter((r) => r.status === "overdue");
  const upcoming = open.filter((r) => r.status !== "overdue");
  const qs = (patch: Partial<Search>) => {
    const p = new URLSearchParams(Object.entries({ tab, kind, q: sp.q, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/dues?${p.toString()}`;
  };
  const tabs = [
    { href: qs({ tab: "pending" }), label: "Pending", count: open.length },
    { href: qs({ tab: "members" }), label: "By member" },
    { href: qs({ tab: "paid" }), label: "Paid" },
    ...(manage ? [{ href: qs({ tab: "setup" }), label: "Raise dues" }] : []),
  ];
  const active = tabs.find((t) => t.href === qs({ tab }))?.href ?? tabs[0].href;

  return (
    <div className="space-y-3">
      <Link href="/business" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />My Business</Link>
      <h1 className="font-display text-[26px] font-extrabold">Dues and payments</h1>
      {!manage && <p className="-mt-2 text-xs text-mute">View only. The treasurer records payments.</p>}
      <div className="grid grid-cols-2 gap-2">
        <div className="card p-3"><div className="font-display text-2xl font-extrabold text-navy">{inr(s.outstanding)}</div><div className="text-xs text-mute">Pending from {s.outstandingMembers} member{s.outstandingMembers === 1 ? "" : "s"}</div></div>
        <div className="card p-3"><div className={`font-display text-2xl font-extrabold ${s.overdue ? "text-brand" : "text-mute"}`}>{inr(s.overdue)}</div><div className="text-xs text-mute">Overdue · {s.overdueMembers} member{s.overdueMembers === 1 ? "" : "s"}</div></div>
        <div className="card col-span-2 p-3">
          <div className="flex items-baseline justify-between"><span className="text-sm font-bold">Meeting fee {s.quarter.label}</span><span className="text-xs text-mute">{s.quarterPaidMembers} of {s.quarterMembers} paid</span></div>
          {s.quarterMembers ? (
            <>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-canvas"><div className="h-full bg-good" style={{ width: `${Math.round((s.quarterCollected / Math.max(1, s.quarterBilled)) * 100)}%` }} /></div>
              <div className="mt-1 text-xs text-mute">{inr(s.quarterCollected)} collected of {inr(s.quarterBilled)}</div>
            </>
          ) : <div className="mt-1 text-xs text-mute">Not raised yet.{manage && <> <Link href={qs({ tab: "setup" })} className="font-semibold text-brand">Raise it now</Link></>}</div>}
        </div>
      </div>
      <Tabs items={tabs} active={active} />
      {tab !== "setup" && (
        <div className="flex flex-wrap items-center gap-2">
          {([[undefined, "All"], ["meeting_fee", "Meeting fee"], ["renewal", "Renewals"]] as const).map(([k, l]) => (
            <Link key={l} href={qs({ kind: k })} className={`chip ${kind === k ? "bg-navy text-white" : "bg-white text-ink border border-line"}`}>{l}</Link>
          ))}
          <form action="/dues" className="min-w-[140px] flex-1">
            <input type="hidden" name="tab" value={tab} />{kind && <input type="hidden" name="kind" value={kind} />}
            <input name="q" defaultValue={sp.q} placeholder="Search member" aria-label="Search member" className="field min-h-10 py-1.5 text-sm" />
          </form>
        </div>
      )}

      {tab === "pending" && (
        <>
          {open.length === 0 && <div className="card p-6 text-center text-sm text-mute">{all.length ? "Nothing pending. Everyone is paid up." : "No dues recorded yet."}{manage && !all.length && <> <Link href={qs({ tab: "setup" })} className="font-semibold text-brand">Raise the quarterly fee</Link></>}</div>}
          {overdue.length > 0 && <section className="space-y-2"><h2 className="font-display text-[15px] font-bold text-brand">Overdue ({overdue.length})</h2><ul className="space-y-2">{overdue.map((r) => <DueItem key={r.id} r={r} manage={manage} today={today} />)}</ul></section>}
          {upcoming.length > 0 && <section className="space-y-2"><h2 className="font-display text-[15px] font-bold">Due ({upcoming.length})</h2><ul className="space-y-2">{upcoming.map((r) => <DueItem key={r.id} r={r} manage={manage} today={today} />)}</ul></section>}
        </>
      )}

      {tab === "members" && <ByMember rows={rows} />}

      {tab === "paid" && <PaidList kind={kind} q={q} manage={manage} />}

      {tab === "setup" && manage && <Setup today={today} />}
    </div>
  );
}

function ByMember({ rows }: { rows: DueRow[] }) {
  const by = new Map<number, { name: string; photoAt: Date | null; pending: number; overdue: number; paid: number; items: DueRow[] }>();
  for (const r of rows) {
    const m = by.get(r.memberId) ?? { name: r.fullName, photoAt: r.photoAt, pending: 0, overdue: 0, paid: 0, items: [] };
    m.pending += r.balance; if (r.status === "overdue") m.overdue += r.balance; m.paid += Math.min(r.paidAmount, r.amount); m.items.push(r);
    by.set(r.memberId, m);
  }
  const list = [...by.entries()].sort((a, b) => b[1].overdue - a[1].overdue || b[1].pending - a[1].pending || a[1].name.localeCompare(b[1].name));
  if (!list.length) return <div className="card p-6 text-center text-sm text-mute">No dues recorded yet.</div>;
  return (
    <ul className="card divide-y divide-line">
      {list.map(([id, m]) => (
        <li key={id} className="flex items-center gap-3 p-3">
          <Avatar memberId={id} name={m.name} hasPhoto={!!m.photoAt} version={m.photoAt?.getTime()} size={36} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold">{m.name}</div>
            <div className="truncate text-xs text-mute">{m.items.filter((i) => i.status !== "paid").map((i) => (i.kind === "meeting_fee" ? i.label : "Renewal")).join(", ") || "All paid"}</div>
          </div>
          <div className="text-right">
            <div className={`font-display text-sm font-extrabold ${m.overdue ? "text-brand" : m.pending ? "text-ink" : "text-good"}`}>{m.pending ? inr(m.pending) : "Paid up"}</div>
            {m.overdue > 0 && <div className="text-[11px] text-brand">{inr(m.overdue)} overdue</div>}
          </div>
        </li>
      ))}
    </ul>
  );
}

async function PaidList({ kind, q, manage }: { kind?: string; q: string; manage: boolean }) {
  const rows = (await recentPayments(200)).filter((r) => (!kind || r.kind === kind) && (!q || r.fullName.toLowerCase().includes(q)));
  if (!rows.length) return <div className="card p-6 text-center text-sm text-mute">No payments recorded yet.</div>;
  return (
    <ul className="card divide-y divide-line">
      {rows.map((r) => (
        <li key={r.id} className="flex items-center gap-3 p-3">
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold">{r.fullName}</div>
            <div className="truncate text-xs text-mute">{r.kind === "meeting_fee" ? `Meeting fee ${r.label}` : KIND_LABEL.renewal} · {fmtDate(r.paidOn)} · {r.paymentMode}{r.reference ? ` · ${r.reference}` : ""}</div>
          </div>
          <div className="text-right">
            <div className="font-display text-sm font-extrabold text-good">{inr(r.paidAmount)}</div>
            {r.paidAmount < r.amount && <div className="text-[11px] text-warn">of {inr(r.amount)}</div>}
          </div>
          {manage && <form action={undoPaymentAction}><input type="hidden" name="id" value={r.id} /><button className="text-xs font-semibold text-mute underline" aria-label={`Undo payment from ${r.fullName}`}>Undo</button></form>}
        </li>
      ))}
    </ul>
  );
}

async function Setup({ today }: { today: string }) {
  const settings = await getDueSettings();
  const members = await db.select({ id: schema.members.id, name: schema.members.fullName }).from(schema.members).where(eq(schema.members.status, "active")).orderBy(asc(schema.members.fullName));
  return (
    <div className="space-y-3">
      <RaiseFeeForm quarters={nearbyQuarters(today)} current={quarterOf(today).key} fee={settings.meetingFee} />
      <RenewalForm members={members} fee={settings.renewalFee} />
      <FeeSettingsForm fee={settings.meetingFee} />
    </div>
  );
}
