import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { istDay } from "./time";

/* ---------- periods ---------- */
export type Period = { key: string; label: string; from: string | null; to: string | null };

/** This week / month / quarter / Indian financial year (April–March) / all time / custom, in India dates. */
export function periodFrom(p?: string, from?: string, to?: string): Period {
  const today = istDay(new Date());
  const [y, m, d] = today.split("-").map(Number);
  const iso = (dt: Date) => dt.toISOString().slice(0, 10);
  const utc = (yy: number, mm: number, dd: number) => new Date(Date.UTC(yy, mm - 1, dd));
  switch (p) {
    case "week": { const t = utc(y, m, d); const back = (t.getUTCDay() + 6) % 7; return { key: "week", label: "This week", from: iso(new Date(t.getTime() - back * 86400000)), to: today }; }
    case "month": return { key: "month", label: "This month", from: iso(utc(y, m, 1)), to: today };
    case "quarter": { const qm = Math.floor((m - 1) / 3) * 3 + 1; return { key: "quarter", label: "This quarter", from: iso(utc(y, qm, 1)), to: today }; }
    case "fy": { const fy = m >= 4 ? y : y - 1; return { key: "fy", label: `FY ${fy}-${String(fy + 1).slice(2)}`, from: iso(utc(fy, 4, 1)), to: today }; }
    case "custom": {
      const ok = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
      if (ok(from) && ok(to) && from! <= to!) return { key: "custom", label: `${from} to ${to}`, from: from!, to: to! };
      return { key: "all", label: "All time", from: null, to: null };
    }
    default: return { key: "all", label: "All time", from: null, to: null };
  }
}

/** SQL condition: column falls inside the period (dates compared in India time). */
function inPeriod(col: SQL, p: Period) {
  if (!p.from) return sql`true`;
  return sql`(${col} at time zone 'Asia/Kolkata')::date between ${p.from}::date and ${p.to}::date`;
}

async function rows<T>(q: SQL): Promise<T[]> {
  return (await db.execute(q)) as unknown as T[];
}
async function one<T>(q: SQL): Promise<T> {
  return (await rows<T>(q))[0];
}

/* ---------- monthly series ---------- */
export type MonthPoint = { month: string; label: string; value: number };

function lastMonths(n: number) {
  const [y, m] = istDay(new Date()).split("-").map(Number);
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) { const dt = new Date(Date.UTC(y, m - 1 - i, 1)); out.push(dt.toISOString().slice(0, 7)); }
  return out;
}
function fill(months: string[], data: { month: string; value: number }[]): MonthPoint[] {
  const map = new Map(data.map((r) => [r.month, Number(r.value)]));
  return months.map((mo) => ({ month: mo, label: new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "UTC" }).format(new Date(`${mo}-01T00:00:00Z`)), value: map.get(mo) ?? 0 }));
}

/* ---------- individual dashboard ---------- */
export async function memberDashboard(memberId: number, p: Period) {
  const lc = inPeriod(sql`l.created_at`, p);
  const k = await one<Record<string, number>>(sql`
    select
      (select count(*) from gives where member_id = ${memberId} and active)::int as gives,
      (select count(*) from asks where member_id = ${memberId} and active)::int as asks,
      (select count(*) from matches where current and (giver_member_id = ${memberId} or asker_member_id = ${memberId}) and status not in ('not_relevant','closed'))::int as active_matches,
      (select count(*) from matches where current and ((giver_member_id = ${memberId} and giver_seen_at is null) or (asker_member_id = ${memberId} and asker_seen_at is null)))::int as new_matches,
      (select count(*) from one_to_ones o where o.status = 'completed' and (o.requester_id = ${memberId} or o.invitee_id = ${memberId}) and ${inPeriod(sql`o.starts_at`, p)})::int as o2o_done,
      (select count(*) from leads l where l.owner_member_id = ${memberId} and ${lc})::int as leads,
      (select count(*) from leads l where l.owner_member_id = ${memberId} and l.furthest_stage >= 1 and ${lc})::int as contacted,
      (select count(*) from leads l where l.owner_member_id = ${memberId} and l.stage = 'proposal' and ${lc})::int as negotiation,
      (select count(*) from leads l where l.owner_member_id = ${memberId} and l.stage = 'won' and ${lc})::int as won,
      (select count(*) from leads l where l.owner_member_id = ${memberId} and l.stage = 'lost' and ${lc})::int as lost,
      (select coalesce(sum(estimated_value), 0) from leads l where l.owner_member_id = ${memberId} and l.stage not in ('won','lost') and ${lc})::float8 as pipeline_value,
      (select coalesce(sum(coalesce(actual_value, estimated_value)), 0) from leads l where l.owner_member_id = ${memberId} and l.stage = 'won' and ${lc})::float8 as won_value,
      (select count(*) from follow_ups f where f.member_id = ${memberId} and f.done_at is null)::int
        + (select count(*) from meeting_outcomes mo where mo.member_id = ${memberId} and mo.next_follow_up is not null and mo.follow_up_done_at is null)::int as pending_follow_ups,
      (select count(*) from leads l where l.referring_member_id = ${memberId} and l.owner_member_id <> ${memberId} and ${lc})::int as referrals_given
  `);
  const funnel = await one<Record<string, number>>(sql`
    select count(*)::int as total, count(*) filter (where furthest_stage >= 1)::int as contacted, count(*) filter (where furthest_stage >= 2)::int as qualified,
      count(*) filter (where furthest_stage >= 4)::int as negotiation, count(*) filter (where stage = 'won')::int as won,
      coalesce(sum(coalesce(actual_value, estimated_value)) filter (where stage = 'won'), 0)::float8 as won_value
    from leads l where l.owner_member_id = ${memberId} and ${lc}`);
  const byStage = await rows<{ stage: string; n: number }>(sql`select stage::text, count(*)::int as n from leads l where l.owner_member_id = ${memberId} and ${lc} group by stage`);
  const months = lastMonths(6);
  const monthlyLeads = fill(months, await rows(sql`select to_char((created_at at time zone 'Asia/Kolkata'), 'YYYY-MM') as month, count(*)::int as value from leads where owner_member_id = ${memberId} and created_at >= ${months[0] + "-01"}::date group by 1`));
  const monthlyWon = fill(months, await rows(sql`select to_char(closed_at, 'YYYY-MM') as month, coalesce(sum(coalesce(actual_value, estimated_value)), 0)::float8 as value from leads where owner_member_id = ${memberId} and stage = 'won' and closed_at >= ${months[0] + "-01"}::date group by 1`));
  const matchConv = await one<Record<string, number>>(sql`
    select count(*)::int as matches,
      count(*) filter (where status in ('accepted','one_to_one_scheduled','one_to_one_completed','opportunity_created'))::int as connected,
      count(*) filter (where status in ('one_to_one_scheduled','one_to_one_completed','opportunity_created'))::int as met,
      count(*) filter (where status = 'opportunity_created')::int as opportunity
    from matches where (giver_member_id = ${memberId} or asker_member_id = ${memberId}) and ${inPeriod(sql`created_at`, p)}`);
  const o2oConv = await one<Record<string, number>>(sql`
    select count(*)::int as completed,
      count(*) filter (where exists (select 1 from leads l where l.one_to_one_id = o.id))::int as with_lead,
      count(*) filter (where exists (select 1 from leads l where l.one_to_one_id = o.id and l.stage = 'won'))::int as with_won
    from one_to_ones o where o.status = 'completed' and (o.requester_id = ${memberId} or o.invitee_id = ${memberId}) and ${inPeriod(sql`o.starts_at`, p)}`);
  return { k, funnel, byStage: Object.fromEntries(byStage.map((r) => [r.stage, r.n])) as Record<string, number>, monthlyLeads, monthlyWon, matchConv, o2oConv };
}

/* ---------- chapter dashboard ---------- */
export async function chapterDashboard(p: Period, memberId?: number) {
  const lc = inPeriod(sql`l.created_at`, p);
  const lm = memberId ? sql`(l.owner_member_id = ${memberId} or l.referring_member_id = ${memberId})` : sql`true`;
  const om = memberId ? sql`(o.requester_id = ${memberId} or o.invitee_id = ${memberId})` : sql`true`;
  const mm = memberId ? sql`(m.giver_member_id = ${memberId} or m.asker_member_id = ${memberId})` : sql`true`;
  const k = await one<Record<string, number>>(sql`
    select
      (select count(*) from members where status = 'active')::int as members,
      (select count(distinct g.member_id) from gives g join members x on x.id = g.member_id where g.active and x.status = 'active')::int as members_gives,
      (select count(distinct a.member_id) from asks a join members x on x.id = a.member_id where a.active and x.status = 'active')::int as members_asks,
      (select count(*) from gives g join members x on x.id = g.member_id where g.active and x.status = 'active' ${memberId ? sql`and g.member_id = ${memberId}` : sql``})::int as gives,
      (select count(*) from asks a join members x on x.id = a.member_id where a.active and x.status = 'active' ${memberId ? sql`and a.member_id = ${memberId}` : sql``})::int as asks,
      (select count(*) from matches m where m.current and ${mm} and ${inPeriod(sql`m.created_at`, p)})::int as matches,
      (select count(*) from matches m where ${mm} and m.status in ('accepted','one_to_one_scheduled','one_to_one_completed','opportunity_created') and ${inPeriod(sql`m.created_at`, p)})::int as accepted,
      (select count(*) from one_to_ones o where ${om} and o.status in ('requested','proposed','confirmed','completed') and ${inPeriod(sql`o.starts_at`, p)})::int as o2o,
      (select count(*) from one_to_ones o where ${om} and o.status = 'completed' and ${inPeriod(sql`o.starts_at`, p)})::int as o2o_done,
      (select count(*) from leads l where ${lm} and ${lc})::int as leads,
      (select count(*) from leads l where ${lm} and l.furthest_stage >= 2 and ${lc})::int as qualified,
      (select count(*) from leads l where ${lm} and l.stage = 'proposal' and ${lc})::int as negotiation,
      (select count(*) from leads l where ${lm} and l.stage = 'won' and ${lc})::int as won,
      (select count(*) from leads l where ${lm} and l.stage = 'lost' and ${lc})::int as lost,
      (select count(distinct lower(trim(customer_name))) from leads l where ${lm} and ${lc})::int as customers,
      (select count(distinct lower(trim(customer_name))) from leads l where ${lm} and l.stage = 'won' and ${lc})::int as won_customers,
      (select coalesce(sum(estimated_value), 0) from leads l where ${lm} and l.stage not in ('won','lost') and ${lc})::float8 as pipeline_value,
      (select coalesce(sum(coalesce(actual_value, estimated_value)), 0) from leads l where ${lm} and l.stage = 'won' and ${lc})::float8 as won_value
  `);
  const funnel = await one<Record<string, number>>(sql`
    select count(*)::int as total, count(*) filter (where furthest_stage >= 1)::int as contacted, count(*) filter (where furthest_stage >= 2)::int as qualified,
      count(*) filter (where furthest_stage >= 4)::int as negotiation, count(*) filter (where stage = 'won')::int as won,
      coalesce(sum(coalesce(actual_value, estimated_value)) filter (where stage = 'won'), 0)::float8 as won_value
    from leads l where ${lm} and ${lc}`);
  const months = lastMonths(6);
  const monthlyLeads = fill(months, await rows(sql`select to_char((created_at at time zone 'Asia/Kolkata'), 'YYYY-MM') as month, count(*)::int as value from leads l where ${lm} and created_at >= ${months[0] + "-01"}::date group by 1`));
  const monthlyWon = fill(months, await rows(sql`select to_char(closed_at, 'YYYY-MM') as month, coalesce(sum(coalesce(actual_value, estimated_value)), 0)::float8 as value from leads l where ${lm} and stage = 'won' and closed_at >= ${months[0] + "-01"}::date group by 1`));
  return { k, funnel, monthlyLeads, monthlyWon };
}

/* ---------- engagement score ---------- */
export type Engagement = { memberId: number; name: string; photoAt: Date | null; total: number; parts: { key: string; label: string; score: number; max: number; detail: string }[] };

/**
 * Transparent 0–100 score from meaningful activity in the last 90 days. It deliberately does not
 * count business value, so members are not ranked only on leads or rupees.
 */
export async function engagementScores(memberId?: number): Promise<Engagement[]> {
  const r = await rows<Record<string, number | string | Date | null>>(sql`
    select m.id, m.full_name as name, m.photo_updated_at as photo_at,
      (case when m.photo_updated_at is not null then 1 else 0 end + case when m.category_id is not null then 1 else 0 end + case when m.company_id is not null then 1 else 0 end
       + case when m.designation is not null then 1 else 0 end + case when m.description is not null then 1 else 0 end + case when m.products_services is not null then 1 else 0 end
       + case when m.email is not null then 1 else 0 end + case when m.website is not null then 1 else 0 end + case when m.location is not null then 1 else 0 end
       + case when m.years_in_business is not null then 1 else 0 end + case when m.preferred_referrals is not null then 1 else 0 end)::int as profile_fields,
      (select count(*) from gives g where g.member_id = m.id and g.active)::int as gives,
      (select count(*) from asks a where a.member_id = m.id and a.active)::int as asks,
      ((select count(*) from connection_requests c where c.from_member_id = m.id and c.created_at > now() - interval '90 days')
        + (select count(*) from connection_requests c where c.to_member_id = m.id and c.status in ('accepted','declined') and c.responded_at > now() - interval '90 days'))::int as responses,
      (select count(*) from one_to_ones o where o.status = 'completed' and (o.requester_id = m.id or o.invitee_id = m.id) and o.starts_at > now() - interval '90 days')::int as o2o,
      (select count(*) from follow_ups f where f.member_id = m.id and f.due_date > current_date - 90 and f.due_date <= current_date)::int as fu_due,
      (select count(*) from follow_ups f where f.member_id = m.id and f.due_date > current_date - 90 and f.due_date <= current_date and f.done_at is not null and (f.done_at at time zone 'Asia/Kolkata')::date <= f.due_date + 1)::int as fu_on_time,
      (select count(*) from leads l where l.referring_member_id = m.id and l.owner_member_id <> m.id and l.created_at > now() - interval '90 days')::int as referrals,
      (select count(*) from success_stories s where (s.referring_member_id = m.id or s.receiving_member_id = m.id) and s.story_date > current_date - 90)::int as stories
    from members m where m.status = 'active' ${memberId ? sql`and m.id = ${memberId}` : sql``}`);
  return r.map((x) => {
    const n = (k: string) => Number(x[k] ?? 0);
    const fuDue = n("fu_due");
    const parts = [
      { key: "profile", label: "Profile completeness", score: Math.round((n("profile_fields") / 11) * 15), max: 15, detail: `${Math.round((n("profile_fields") / 11) * 100)}% complete` },
      { key: "giveask", label: "Gives and Asks", score: Math.min(n("gives"), 5) * 2 + Math.min(n("asks"), 5) * 2, max: 20, detail: `${n("gives")} Gives, ${n("asks")} Asks active` },
      { key: "responses", label: "Match responses", score: Math.min(n("responses"), 5) * 3, max: 15, detail: `${n("responses")} help offers, requests and replies` },
      { key: "o2o", label: "One-to-ones", score: Math.min(n("o2o"), 4) * 5, max: 20, detail: `${n("o2o")} completed` },
      { key: "followups", label: "Follow-up discipline", score: fuDue ? Math.round((n("fu_on_time") / fuDue) * 10) : 5, max: 10, detail: fuDue ? `${n("fu_on_time")} of ${fuDue} on time` : "None due yet" },
      { key: "referrals", label: "Referral activity", score: Math.min(n("referrals"), 3) * 5, max: 15, detail: `${n("referrals")} referrals given` },
      { key: "stories", label: "Success stories", score: Math.min(n("stories"), 1) * 5, max: 5, detail: `${n("stories")} recorded` },
    ];
    return { memberId: Number(x.id), name: String(x.name), photoAt: (x.photo_at as Date | null) ?? null, total: parts.reduce((t, q) => t + q.score, 0), parts };
  }).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}

/* ---------- leaderboard ---------- */
export async function leaderboard(p: Period) {
  const lc = inPeriod(sql`l.created_at`, p);
  return rows<{ id: number; name: string; photo_at: Date | null; o2o: number; given: number; received: number; won: number; won_value: number }>(sql`
    select m.id, m.full_name as name, m.photo_updated_at as photo_at,
      (select count(*) from one_to_ones o where o.status = 'completed' and (o.requester_id = m.id or o.invitee_id = m.id) and ${inPeriod(sql`o.starts_at`, p)})::int as o2o,
      (select count(*) from leads l where l.referring_member_id = m.id and l.owner_member_id <> m.id and ${lc})::int as given,
      (select count(*) from leads l where l.owner_member_id = m.id and ${lc})::int as received,
      (select count(*) from leads l where l.owner_member_id = m.id and l.stage = 'won' and ${lc})::int as won,
      (select coalesce(sum(coalesce(actual_value, estimated_value)), 0) from leads l where l.owner_member_id = m.id and l.stage = 'won' and ${lc})::float8 as won_value
    from members m where m.status = 'active'
    order by 5 desc, 4 desc, 6 desc, 2 asc`);
}

/* ---------- monthly recognition ---------- */
export type Award = { key: string; title: string; why: string; winners: { id: number; name: string; photoAt: Date | null; value: number }[] };

/** Positive monthly recognition. A month is "YYYY-MM"; ties share the award; nobody wins with zero. */
export async function recognition(month: string): Promise<Award[]> {
  const start = `${month}-01`;
  const range = (col: SQL) => sql`(${col} at time zone 'Asia/Kolkata')::date >= ${start}::date and (${col} at time zone 'Asia/Kolkata')::date < (${start}::date + interval '1 month')`;
  const rangeDate = (col: SQL) => sql`${col} >= ${start}::date and ${col} < (${start}::date + interval '1 month')`;
  const q = await rows<Record<string, number | string | Date | null>>(sql`
    select m.id, m.full_name as name, m.photo_updated_at as photo_at,
      ((select count(*) from connection_requests c where c.from_member_id = m.id and c.kind = 'can_help' and ${range(sql`c.created_at`)})
        + (select count(*) from leads l where l.referring_member_id = m.id and l.owner_member_id <> m.id and ${range(sql`l.created_at`)}))::int as helpful,
      (select count(*) from one_to_ones o where o.status = 'completed' and (o.requester_id = m.id or o.invitee_id = m.id) and ${range(sql`o.starts_at`)})::int as o2o,
      (select count(*) from leads l where l.referring_member_id = m.id and l.owner_member_id <> m.id and l.stage = 'won' and ${rangeDate(sql`l.closed_at`)})::int as referrals_won,
      (select count(*) from follow_ups f where f.member_id = m.id and f.done_at is not null and ${range(sql`f.done_at`)} and (f.done_at at time zone 'Asia/Kolkata')::date <= f.due_date + 1)::int as fu_on_time,
      (select count(*) from follow_ups f where f.member_id = m.id and ${rangeDate(sql`f.due_date`)})::int as fu_due,
      ((select count(*) from gives g where g.member_id = m.id and ${range(sql`g.updated_at`)}) + (select count(*) from asks a where a.member_id = m.id and ${range(sql`a.updated_at`)}))::int as contributor
    from members m where m.status = 'active'`);
  const pick = (key: string, title: string, why: string, score: (x: Record<string, number | string | Date | null>) => number, unit: (v: number) => string): Award => {
    const scored = q.map((x) => ({ id: Number(x.id), name: String(x.name), photoAt: (x.photo_at as Date | null) ?? null, value: score(x) })).filter((x) => x.value > 0);
    const best = Math.max(0, ...scored.map((x) => x.value));
    return { key, title, why: best ? `${why} · ${unit(best)}` : why, winners: best ? scored.filter((x) => x.value === best).slice(0, 3) : [] };
  };
  const n = (x: Record<string, unknown>, k: string) => Number(x[k] ?? 0);
  return [
    pick("helpful", "Most Helpful Member", "“I can help” offers and referrals given", (x) => n(x, "helpful"), (v) => `${v} this month`),
    pick("o2o", "Most One-to-Ones", "Completed one-to-ones", (x) => n(x, "o2o"), (v) => `${v} ${v === 1 ? "meeting" : "meetings"}`),
    pick("referrals", "Most Successful Referrals", "Referrals given that were won", (x) => n(x, "referrals_won"), (v) => `${v} won`),
    pick("followup", "Highest Follow-Up Discipline", "Follow-ups done on time (at least 3)", (x) => (n(x, "fu_on_time") >= 3 ? n(x, "fu_on_time") : 0), (v) => `${v} on time`),
    pick("contributor", "Most Active Give/Ask Contributor", "Gives and Asks added or refreshed", (x) => n(x, "contributor"), (v) => `${v} updates`),
  ];
}
