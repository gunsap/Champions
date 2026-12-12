import Link from "@/components/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getGive, getAsk, INDUSTRIES, DESIGNATIONS, COMPANY_TYPES, ASSISTANCE, MAX_ACTIVE, slotCounts } from "@/lib/gives-asks";
import { categoriesInUse, getMember } from "@/lib/members";
import { deleteGiveAction, deleteAskAction } from "@/app/actions/gives-asks";
import { GiveAskForm } from "./give-ask-form";
import { Icon } from "./icons";
import { db, schema } from "@/db";
import { eq, or } from "drizzle-orm";

/** New or edit screen for a Give or Ask. */
export async function ItemEditor({ kind, id, memberParam }: { kind: "give" | "ask"; id?: number; memberParam?: string }) {
  const user = await requireUser();
  const item = id ? (kind === "give" ? await getGive(id) : await getAsk(id)) : null;
  if (id && !item) notFound();
  const memberId = item?.memberId ?? (memberParam && user.role === "admin" ? Number(memberParam) : user.memberId);
  if (!memberId) return <div className="card p-6 text-sm text-mute">Your login is not linked to a member profile yet.</div>;
  if (user.role !== "admin" && memberId !== user.memberId) notFound();
  const own = memberId === user.memberId;
  const member = await getMember(memberId);
  const base = kind === "give" ? "/business/gives" : "/business/asks";
  const back = own ? base : `${base}?member=${memberId}`;
  const word = kind === "give" ? "Give" : "Ask";
  const counts = await slotCounts(memberId);
  const full = !item && (kind === "give" ? counts.gives.active : counts.asks.active) >= MAX_ACTIVE;
  const cats = (await categoriesInUse()).map((c) => c.name);
  const used = item ? (await db.select({ id: schema.connectionRequests.id }).from(schema.connectionRequests)
    .where(kind === "give" ? eq(schema.connectionRequests.giveId, item.id) : or(eq(schema.connectionRequests.askId, item.id))).limit(1))[0] : null;

  return (
    <div className="space-y-3">
      <Link href={back} className="inline-flex items-center gap-1 text-sm font-semibold text-mute"><Icon name="back" size={18} />{own ? `My ${word}s` : `${member?.fullName}'s ${word}s`}</Link>
      <h1 className="font-display text-[26px] font-extrabold">{item ? `Edit ${word}` : `New ${word}`}</h1>
      {!own && <p className="rounded-xl bg-warn-soft p-3 text-sm text-warn">Admin: editing for {member?.fullName}.</p>}
      {full ? (
        <div className="card p-6 text-sm">All {MAX_ACTIVE} {word} slots are in use. <Link href={back} className="font-bold text-brand">Make one inactive</Link> first.</div>
      ) : (
        <GiveAskForm kind={kind} memberId={memberId} back={back}
          v={item ? { ...item, requiredBy: "requiredBy" in item ? item.requiredBy : null } : {}}
          options={{ industries: INDUSTRIES, designations: DESIGNATIONS, companyTypes: COMPANY_TYPES, assistance: ASSISTANCE, categories: cats }} />
      )}
      {item && !item.active && !used && (
        <form action={kind === "give" ? deleteGiveAction : deleteAskAction} className="pt-2">
          <input type="hidden" name="id" value={item.id} />
          <button className="w-full text-center text-sm font-semibold text-brand">Delete this inactive {word}</button>
        </form>
      )}
    </div>
  );
}
