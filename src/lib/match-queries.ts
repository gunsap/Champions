import "server-only";
import { and, desc, eq, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db, schema } from "@/db";

const mt = schema.matches, g = schema.gives, a = schema.asks, c = schema.categories, co = schema.companies;
const giver = alias(schema.members, "giver"), asker = alias(schema.members, "asker");
const gc = alias(c, "gc"), ac = alias(c, "ac"), gco = alias(co, "gco"), aco = alias(co, "aco");

const cols = {
  id: mt.id, score: mt.score, reasons: mt.reasons, status: mt.status, current: mt.current, createdAt: mt.createdAt, updatedAt: mt.updatedAt,
  giverSeenAt: mt.giverSeenAt, askerSeenAt: mt.askerSeenAt,
  give: { id: g.id, title: g.title, description: g.description, assistanceType: g.assistanceType, targetDesignation: g.targetDesignation },
  ask: { id: a.id, title: a.title, description: a.description, priority: a.priority, requiredBy: a.requiredBy, expectedIntro: a.expectedIntro },
  giver: { id: giver.id, name: giver.fullName, category: gc.name, company: gco.name, photoAt: giver.photoUpdatedAt, mobile: giver.mobile, showMobile: giver.showMobile },
  asker: { id: asker.id, name: asker.fullName, category: ac.name, company: aco.name, photoAt: asker.photoUpdatedAt, mobile: asker.mobile, showMobile: asker.showMobile },
};

function base() {
  return db.select(cols).from(mt)
    .innerJoin(g, eq(mt.giveId, g.id)).innerJoin(a, eq(mt.askId, a.id))
    .innerJoin(giver, eq(mt.giverMemberId, giver.id)).innerJoin(asker, eq(mt.askerMemberId, asker.id))
    .leftJoin(gc, eq(giver.categoryId, gc.id)).leftJoin(gco, eq(giver.companyId, gco.id))
    .leftJoin(ac, eq(asker.categoryId, ac.id)).leftJoin(aco, eq(asker.companyId, aco.id));
}

export type MatchItem = Awaited<ReturnType<typeof getMatch>> & {};

/** Matches for one member: side "asks" = others' Gives for my Asks; "gives" = others' Asks my Gives can help. */
const bothActive = sql`${giver.status} = 'active' and ${asker.status} = 'active'`;

export async function myMatches(memberId: number, side: "asks" | "gives" | "all", minScore: number) {
  const who = side === "asks" ? eq(mt.askerMemberId, memberId) : side === "gives" ? eq(mt.giverMemberId, memberId)
    : or(eq(mt.askerMemberId, memberId), eq(mt.giverMemberId, memberId));
  return base().where(and(who, bothActive, eq(mt.current, true), sql`${mt.score} >= ${minScore}`, sql`${mt.status} not in ('not_relevant','closed')`))
    .orderBy(desc(mt.score), desc(mt.createdAt));
}

export async function chapterMatches(minScore: number, limit = 200) {
  return base().where(and(bothActive, eq(mt.current, true), sql`${mt.score} >= ${minScore}`)).orderBy(desc(mt.score), desc(mt.createdAt)).limit(limit);
}

export async function closedMatches(memberId: number) {
  return base().where(and(or(eq(mt.askerMemberId, memberId), eq(mt.giverMemberId, memberId)), sql`${mt.status} in ('not_relevant','closed')`))
    .orderBy(desc(mt.updatedAt)).limit(30);
}

export async function getMatch(id: number) {
  return (await base().where(eq(mt.id, id)).limit(1))[0] ?? null;
}

/** Matches on one Give or Ask, for profile cards. */
export async function matchCountFor(kind: "give" | "ask", id: number, minScore: number) {
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(mt)
    .where(and(kind === "give" ? eq(mt.giveId, id) : eq(mt.askId, id), eq(mt.current, true), sql`${mt.score} >= ${minScore}`));
  return r.n;
}

export async function unseenMatchCount(memberId: number, minScore: number) {
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(mt).where(and(eq(mt.current, true), sql`${mt.score} >= ${minScore}`,
    or(and(eq(mt.askerMemberId, memberId), sql`${mt.askerSeenAt} is null`), and(eq(mt.giverMemberId, memberId), sql`${mt.giverSeenAt} is null`))));
  return r.n;
}

/* ---------- connection requests ---------- */
const cr = schema.connectionRequests;
const from = alias(schema.members, "req_from"), to = alias(schema.members, "req_to");
const fc = alias(c, "fc"), tc = alias(c, "tc");

export async function listRequests(memberId: number) {
  return db.select({
    id: cr.id, kind: cr.kind, status: cr.status, message: cr.message, reply: cr.reply, createdAt: cr.createdAt, respondedAt: cr.respondedAt, matchId: cr.matchId,
    askTitle: a.title, giveTitle: g.title,
    from: { id: from.id, name: from.fullName, category: fc.name, photoAt: from.photoUpdatedAt, mobile: from.mobile },
    to: { id: to.id, name: to.fullName, category: tc.name, photoAt: to.photoUpdatedAt, mobile: to.mobile },
  }).from(cr)
    .innerJoin(from, eq(cr.fromMemberId, from.id)).innerJoin(to, eq(cr.toMemberId, to.id))
    .leftJoin(fc, eq(from.categoryId, fc.id)).leftJoin(tc, eq(to.categoryId, tc.id))
    .leftJoin(a, eq(cr.askId, a.id)).leftJoin(g, eq(cr.giveId, g.id))
    .where(or(eq(cr.fromMemberId, memberId), eq(cr.toMemberId, memberId)))
    .orderBy(sql`case ${cr.status} when 'pending' then 0 else 1 end`, desc(cr.createdAt)).limit(60);
}
export type RequestItem = Awaited<ReturnType<typeof listRequests>>[number];

export async function pendingIncoming(memberId: number) {
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(cr).where(and(eq(cr.toMemberId, memberId), eq(cr.status, "pending")));
  return r.n;
}

export async function unreadNotifications(memberId: number) {
  const n = schema.notifications;
  const [r] = await db.select({ c: sql<number>`count(*)::int` }).from(n).where(and(eq(n.memberId, memberId), sql`${n.readAt} is null`));
  return r.c;
}
