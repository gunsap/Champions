import Link from "@/components/link";
import { requireUser } from "@/lib/auth";
import { listRequests, type RequestItem } from "@/lib/match-queries";
import { acceptRequestAction, declineRequestAction, withdrawRequestAction } from "@/app/actions/matches";
import { formatMobile } from "@/lib/members";
import { Avatar } from "@/components/avatar";
import { Icon } from "@/components/icons";
import { fmtDate } from "@/components/item-card";

const TONE: Record<string, string> = { pending: "bg-warn-soft text-warn", accepted: "bg-good-soft text-good", declined: "bg-canvas text-mute", withdrawn: "bg-canvas text-mute" };

function Req({ r, incoming }: { r: RequestItem; incoming: boolean }) {
  const p = incoming ? r.from : r.to;
  const what = r.kind === "can_help" ? (incoming ? `can help with your Ask` : `You offered help with`) : (incoming ? `asked about your Give` : `You asked about`);
  const item = r.kind === "can_help" ? r.askTitle : r.giveTitle;
  return (
    <li id={`r${r.id}`} className="card p-3.5">
      <div className="flex items-start gap-3">
        <Link href={`/members/${p.id}`}><Avatar memberId={p.id} name={p.name} hasPhoto={!!p.photoAt} version={p.photoAt?.getTime()} size={44} /></Link>
        <div className="min-w-0 flex-1">
          <p className="text-sm"><b>{incoming ? p.name : ""}</b> {incoming ? what : <>{what} <b>{p.name}</b>&apos;s {r.kind === "can_help" ? "Ask" : "Give"}</>}</p>
          {item && <p className="mt-0.5 text-sm font-semibold">“{item}”</p>}
          {r.message && <p className="mt-1 rounded-lg bg-canvas p-2 text-sm">{r.message}</p>}
          {r.reply && <p className="mt-1 rounded-lg bg-good-soft/60 p-2 text-sm">Reply: {r.reply}</p>}
          <div className="mt-1.5 flex items-center gap-2 text-[11px] text-mute"><span className={`chip ${TONE[r.status]}`}>{r.status}</span>{fmtDate(r.createdAt)}
            {r.matchId && <Link href={`/matches/${r.matchId}`} className="font-bold text-navy">View match</Link>}</div>
        </div>
      </div>
      {incoming && r.status === "pending" && (
        <form action={acceptRequestAction} className="mt-3 space-y-2">
          <input type="hidden" name="id" value={r.id} />
          <input name="reply" maxLength={500} className="field" placeholder="Reply (optional), e.g. a good time to talk" aria-label="Reply" />
          <div className="grid grid-cols-2 gap-2">
            <button formAction={declineRequestAction} className="btn btn-soft">Not now</button>
            <button className="btn btn-primary"><Icon name="check" size={16} />Accept</button>
          </div>
        </form>
      )}
      {!incoming && r.status === "pending" && (
        <form action={withdrawRequestAction} className="mt-2"><input type="hidden" name="id" value={r.id} /><button className="text-xs font-semibold text-mute">Withdraw request</button></form>
      )}
      {r.status === "accepted" && p.mobile && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <a href={`tel:+91${p.mobile}`} className="btn btn-soft"><Icon name="phone" size={16} />{formatMobile(p.mobile)}</a>
          <a href={`https://wa.me/91${p.mobile}`} target="_blank" rel="noopener noreferrer" className="btn btn-soft"><Icon name="whatsapp" size={16} />WhatsApp</a>
        </div>
      )}
    </li>
  );
}

export default async function Requests() {
  const user = await requireUser();
  if (!user.memberId) return <div className="card p-6 text-sm text-mute">Your login is not linked to a member profile.</div>;
  const rows = await listRequests(user.memberId);
  const incoming = rows.filter((r) => r.to.id === user.memberId);
  const outgoing = rows.filter((r) => r.from.id === user.memberId);
  return (
    <div className="space-y-3">
      <Link href="/matches" className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />Smart Matches</Link>
      <h1 className="font-display text-[26px] font-extrabold">Connection requests</h1>
      <h2 className="font-display text-[15px] font-bold">Received ({incoming.filter((r) => r.status === "pending").length} waiting)</h2>
      {incoming.length === 0 ? <p className="card p-4 text-sm text-mute">No requests yet. When someone taps “I can help” on your Ask, it shows here.</p>
        : <ul className="space-y-2">{incoming.map((r) => <Req key={r.id} r={r} incoming />)}</ul>}
      <h2 className="pt-2 font-display text-[15px] font-bold">Sent</h2>
      {outgoing.length === 0 ? <p className="card p-4 text-sm text-mute">Tap “I can help” on any <Link href="/asks" className="font-bold text-brand">Ask</Link> to offer an introduction.</p>
        : <ul className="space-y-2">{outgoing.map((r) => <Req key={r.id} r={r} incoming={false} />)}</ul>}
    </div>
  );
}
