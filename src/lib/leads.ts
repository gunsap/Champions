import "server-only";
import { desc, eq, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db, schema } from "@/db";
import type { CurrentUser } from "./auth";

const l = schema.leads;
const owner = alias(schema.members, "owner"), ref = alias(schema.members, "ref");
const cols = {
  lead: l,
  owner: { id: owner.id, name: owner.fullName, photoAt: owner.photoUpdatedAt },
  referrer: { id: ref.id, name: ref.fullName, photoAt: ref.photoUpdatedAt },
};
function base() {
  return db.select(cols).from(l).innerJoin(owner, eq(l.ownerMemberId, owner.id)).leftJoin(ref, eq(l.referringMemberId, ref.id));
}

/** A lead is visible to the member receiving the business, the referrer, its creator, the head table and the admin. */
export function canSeeLead(user: CurrentUser, lead: { ownerMemberId: number; referringMemberId: number | null; createdByMemberId: number | null }) {
  if (user.role === "admin" || user.role === "leadership") return true;
  return !!user.memberId && [lead.ownerMemberId, lead.referringMemberId, lead.createdByMemberId].includes(user.memberId);
}

export async function getLead(id: number) {
  return (await base().where(eq(l.id, id)).limit(1))[0] ?? null;
}

export async function myLeads(memberId: number) {
  return base().where(or(eq(l.ownerMemberId, memberId), eq(l.referringMemberId, memberId), eq(l.createdByMemberId, memberId))).orderBy(desc(l.createdAt));
}

export async function leadsForMeeting(meetingId: number) {
  return base().where(eq(l.oneToOneId, meetingId)).orderBy(desc(l.createdAt));
}

export const leadCode = (id: number) => `L-${String(id).padStart(4, "0")}`;
export const STAGE_LABEL: Record<string, string> = {
  generated: "Lead generated", contacted: "Contacted", qualified: "Qualified", meeting: "Meeting / discussion",
  proposal: "Proposal / negotiation", won: "Won", lost: "Lost",
};
export const SOURCE_LABEL: Record<string, string> = {
  match: "Give/Ask match", one_to_one: "One-to-one", member_referral: "Member referral", external_referral: "External referral", other: "Other",
};
