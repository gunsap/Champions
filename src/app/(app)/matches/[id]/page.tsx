import Link from "@/components/link";
import { notFound } from "next/navigation";
import { and, desc, eq, isNull, or } from "drizzle-orm";
import { requireUser, isLeadership } from "@/lib/auth";
import { db, schema } from "@/db";
import { getMatch } from "@/lib/match-queries";
import { getThresholds } from "@/lib/settings";
import { band } from "@/lib/match-core";
import { formatMobile } from "@/lib/members";
import { Avatar } from "@/components/avatar";
import { Icon } from "@/components/icons";
import { ScoreRing } from "@/components/score";
import { StatusChip, StatusButton } from "@/components/match-ui";
import { HelpButton } from "@/components/help-button";
import { fmtDate } from "@/components/item-card";

export default async function MatchDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const m = await getMatch(id);
  if (!m) notFound();
  const me = user.memberId;
  const iGive = me === m.giver.id, iAsk = me === m.asker.id;
  if (!iGive && !iAsk && !isLeadership(user)) notFound();
  const t = await getThresholds();

  // Opening the match marks it seen for this side, and moves New to Viewed.
  const mt = schema.matches;
  if (iGive && !m.giverSeenAt) await db.update(mt).set({ giverSeenAt: new Date() }).where(eq(mt.id, id));
  if (iAsk && !m.askerSeenAt) await db.update(mt).set({ askerSeenAt: new Date() }).where(eq(mt.id, id));
  if ((iGive || iAsk) && m.status === "new") await db.update(mt).set({ status: "viewed" }).where(eq(mt.id, id));
  if (me) await db.update(schema.notifications).set({ readAt: new Date() })
    .where(and(eq(schema.notifications.memberId, me), eq(schema.notifications.link, `/matches/${id}`), isNull(schema.notifications.readAt)));
  const status = (iGive || iAsk) && m.status === "new" ? "viewed" : m.status;

  const cr = schema.connectionRequests;
  const reqs = await db.select().from(cr).where(or(eq(cr.matchId, id), and(eq(cr.askId, m.ask.id), eq(cr.giveId, m.give.id)))).orderBy(desc(cr.createdAt));
  const myPending = reqs.find((r) => r.fromMemberId === me && r.status === "pending");
  const connected = reqs.some((r) => r.status === "accepted") || status === "accepted";
  const other = iGive ? m.asker : m.giver;
  const showContact = other.mobile && (other.showMobile || connected || isLeadership(user));
  const b = band(m.score, t);
  const closed = status === "not_relevant" || status === "closed";

  return (
    <div className="space-y-3">
      <Link href={`/matches?tab=${iGive ? "gives" : iAsk ? "asks" : "chapter"}`} className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />Smart Matches</Link>
      <section className="card p-4">
        <div className="flex items-center gap-4">
          <ScoreRing score={m.score} t={t} size={72} />
          <div>
            <p className="font-display text-xl font-extrabold">{b.label}</p>
            <div className="mt-1 flex flex-wrap gap-1.5"><StatusChip status={status} />{!m.current && <span className="chip bg-canvas text-mute">No longer current</span>}</div>
          </div>
        </div>
        {m.reasons.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm">{m.reasons.map((r) => <li key={r} className="flex gap-2"><Icon name="check" size={16} className="mt-0.5 flex-none text-good" />{r}</li>)}</ul>
        )}
      </section>

      {[{ who: m.giver, kind: "give" as const, item: m.give, cap: iGive ? "Your Give" : "Give" }, { who: m.asker, kind: "ask" as const, item: m.ask, cap: iAsk ? "Your Ask" : "Ask" }].map(({ who, kind, item, cap }) => (
        <section key={kind} className="card p-4">
          <Link href={`/members/${who.id}`} className="flex items-center gap-3">
            <Avatar memberId={who.id} name={who.name} hasPhoto={!!who.photoAt} version={who.photoAt?.getTime()} size={48} />
            <span className="min-w-0"><span className="block font-bold">{who.name}{who.id === me && " (you)"}</span><span className="block truncate text-xs text-mute">{[who.category, who.company].filter(Boolean).join(" · ")}</span></span>
          </Link>
          <div className={`mt-3 rounded-xl p-3 ${kind === "give" ? "bg-good-soft/60" : "bg-brand-soft/60"}`}>
            <p className={`text-xs font-bold uppercase tracking-wide ${kind === "give" ? "text-good" : "text-brand"}`}>{cap}</p>
            <p className="mt-0.5 font-semibold">{item.title}</p>
            {item.description && <p className="mt-1 text-sm text-mute">{item.description}</p>}
            {"requiredBy" in item && item.requiredBy && <p className="mt-1 text-xs font-semibold text-warn">Needed by {fmtDate(item.requiredBy)}</p>}
          </div>
        </section>
      ))}

      {(iGive || iAsk) && (
        <section className="card space-y-2 p-4">
          <h2 className="font-display text-[15px] font-bold">Next step with {other.name.split(" ")[0]}</h2>
          {showContact && (
            <div className="grid grid-cols-2 gap-2">
              <a href={`tel:+91${other.mobile}`} className="btn btn-soft"><Icon name="phone" size={16} />{formatMobile(other.mobile)}</a>
              <a href={`https://wa.me/91${other.mobile}`} target="_blank" rel="noopener noreferrer" className="btn btn-soft"><Icon name="whatsapp" size={16} />WhatsApp</a>
            </div>
          )}
          {!closed && !connected && (
            myPending ? <p className="flex items-center gap-1.5 text-sm font-semibold text-good"><Icon name="check" size={16} />Request sent {fmtDate(myPending.createdAt)}. Waiting for a reply.</p>
              : iGive ? <HelpButton kind="can_help" targetId={m.ask.id} ownerName={m.asker.name.split(" ")[0]} />
              : <HelpButton kind="intro_request" targetId={m.give.id} ownerName={m.giver.name.split(" ")[0]} />
          )}
          {connected && <p className="rounded-xl bg-good-soft p-3 text-sm text-good">You&apos;re connected. Book a one-to-one to explore it properly.</p>}
          {!closed && (
            <div className="grid grid-cols-2 gap-2">
              <Link href={`/one-to-one/new?match=${id}`} className="btn btn-navy"><Icon name="cal" size={16} />Schedule 1-2-1</Link>
              <Link href={`/leads/new?match=${id}`} className="btn btn-soft"><Icon name="brief" size={16} />Create opportunity</Link>
            </div>
          )}
          <div className="flex gap-2">
            {!closed && ["new", "viewed"].includes(status) && <StatusButton id={id} act="interested" label="Interested" icon="spark" />}
            {!closed && !connected && <StatusButton id={id} act="connected" label="Mark connected" icon="check" />}
            {!closed ? <StatusButton id={id} act="not_relevant" label="Not relevant" icon="x" /> : <StatusButton id={id} act="reopen" label="Reopen match" icon="match" />}
          </div>
        </section>
      )}

      {reqs.length > 0 && (
        <section className="card p-4">
          <h2 className="font-display text-[15px] font-bold">Activity</h2>
          <ul className="mt-2 space-y-2 text-sm">
            {reqs.map((r) => (
              <li key={r.id} className="flex gap-2"><Icon name="link" size={16} className="mt-0.5 flex-none text-mute" />
                <span>{r.fromMemberId === m.giver.id ? m.giver.name : m.asker.name} {r.kind === "can_help" ? "offered help" : "asked for an introduction"} · <b>{r.status}</b> · {fmtDate(r.createdAt)}
                  {r.message && <span className="block text-mute">“{r.message}”</span>}{r.reply && <span className="block text-mute">Reply: “{r.reply}”</span>}</span></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
