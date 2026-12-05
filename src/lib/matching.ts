import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { scoreMatch, type GiveLike, type AskLike } from "./match-core";
import { getThresholds } from "./settings";
import { notify } from "./notify";

const g = schema.gives, a = schema.asks, m = schema.members, c = schema.categories, mt = schema.matches;

type GiveRow = GiveLike & { id: number; memberId: number; name: string };
type AskRow = AskLike & { id: number; memberId: number; name: string };

async function activeGives(ids?: number[]): Promise<GiveRow[]> {
  return db.select({
    id: g.id, memberId: g.memberId, name: m.fullName, title: g.title, description: g.description, industry: g.industry,
    category: g.category, targetDesignation: g.targetDesignation, targetCompanyType: g.targetCompanyType,
    keywords: g.keywords, geography: g.geography, memberCategory: c.name,
  }).from(g).innerJoin(m, eq(g.memberId, m.id)).leftJoin(c, eq(m.categoryId, c.id))
    .where(and(eq(g.active, true), eq(m.status, "active"), ids ? inArray(g.id, ids) : undefined));
}

async function activeAsks(ids?: number[]): Promise<AskRow[]> {
  return db.select({
    id: a.id, memberId: a.memberId, name: m.fullName, title: a.title, description: a.description, industry: a.industry,
    category: a.category, targetCompany: a.targetCompany, targetDesignation: a.targetDesignation,
    keywords: a.keywords, expectedIntro: a.expectedIntro, geography: a.geography,
  }).from(a).innerJoin(m, eq(a.memberId, m.id))
    .where(and(eq(a.active, true), eq(m.status, "active"), ids ? inArray(a.id, ids) : undefined));
}

/**
 * Scores the given pairs and upserts one match row per Give–Ask pair.
 * Pairs below the minimum are kept but marked not current, so history and status survive edits.
 * Members are notified once, the first time a pair becomes a match.
 */
async function upsertPairs(gs: GiveRow[], as: AskRow[], notifyNew: boolean) {
  const t = await getThresholds();
  let created = 0;
  if (!gs.length || !as.length) return 0;
  const existingRows = await db.select({ id: mt.id, giveId: mt.giveId, askId: mt.askId, score: mt.score, current: mt.current }).from(mt)
    .where(gs.length === 1 ? eq(mt.giveId, gs[0].id) : as.length === 1 ? eq(mt.askId, as[0].id) : undefined);
  const existing = new Map(existingRows.map((r) => [`${r.giveId}:${r.askId}`, r]));
  for (const give of gs) {
    for (const ask of as) {
      if (give.memberId === ask.memberId) continue;
      const r = scoreMatch(give, ask);
      const current = r.score >= t.potential;
      const ex = existing.get(`${give.id}:${ask.id}`);
      if (ex) {
        await db.update(mt).set({ score: r.score, reasons: r.reasons, current, updatedAt: new Date() }).where(eq(mt.id, ex.id));
      } else if (current) {
        const [row] = await db.insert(mt).values({
          giveId: give.id, askId: ask.id, giverMemberId: give.memberId, askerMemberId: ask.memberId,
          score: r.score, reasons: r.reasons, current: true,
        }).onConflictDoNothing().returning({ id: mt.id });
        if (row) {
          created++;
          if (notifyNew) {
            await notify(ask.memberId, "match_new", `${give.name} can help with your Ask`, `“${ask.title}” matches their Give “${give.title}” (${r.score}%).`, `/matches/${row.id}`);
            await notify(give.memberId, "match_new", `Your Give matches ${ask.name}'s Ask`, `“${give.title}” matches “${ask.title}” (${r.score}%).`, `/matches/${row.id}`);
          }
        }
      }
    }
  }
  return created;
}

/** Marks every match of a Give or Ask as not current (it was deactivated or deleted). */
async function retire(where: ReturnType<typeof eq>) {
  await db.update(mt).set({ current: false, updatedAt: new Date() }).where(where);
}

export async function refreshForGive(giveId: number) {
  const [give] = await activeGives([giveId]);
  if (!give) return retire(eq(mt.giveId, giveId));
  const asks = (await activeAsks()).filter((x) => x.memberId !== give.memberId);
  await db.update(mt).set({ current: false }).where(and(eq(mt.giveId, giveId), sql`${mt.askId} not in (select id from asks where active)`));
  return upsertPairs([give], asks, true);
}

export async function refreshForAsk(askId: number) {
  const [ask] = await activeAsks([askId]);
  if (!ask) return retire(eq(mt.askId, askId));
  const gs = (await activeGives()).filter((x) => x.memberId !== ask.memberId);
  await db.update(mt).set({ current: false }).where(and(eq(mt.askId, askId), sql`${mt.giveId} not in (select id from gives where active)`));
  return upsertPairs(gs, [ask], true);
}

/** Full recompute, used after threshold changes or member activation changes. Does not re-notify existing pairs. */
export async function recomputeAll(notifyNew = true) {
  const [gs, as] = await Promise.all([activeGives(), activeAsks()]);
  await db.update(mt).set({ current: false }).where(sql`${mt.giveId} not in (select g.id from gives g join members m on m.id = g.member_id where g.active and m.status = 'active')
    or ${mt.askId} not in (select a.id from asks a join members m on m.id = a.member_id where a.active and m.status = 'active')`);
  return upsertPairs(gs, as, notifyNew);
}

