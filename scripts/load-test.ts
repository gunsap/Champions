/**
 * Load test: N members using the app at the same time.
 *
 *   DATABASE_URL=<a TEST database> BASE_URL=http://localhost:3000 npx tsx scripts/load-test.ts
 *
 * Signs in N simulated members by creating sessions directly in the database (so never
 * point DATABASE_URL at the live database), then each member opens pages the way a person
 * would: home, members, a profile, one-to-ones, matches, leads, notifications, photos.
 * Phase 1 is everybody browsing with a short pause between taps; phase 2 is everybody
 * tapping at the very same moment, over and over, with no pause.
 *
 * Options (environment): USERS=60  BROWSE_SECONDS=120  BURST_ROUNDS=10
 */
import postgres from "postgres";
import { createHash, randomBytes } from "crypto";

const BASE = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const USERS = Number(process.env.USERS ?? 60);
const BROWSE_SECONDS = Number(process.env.BROWSE_SECONDS ?? 120);
const BURST_ROUNDS = Number(process.env.BURST_ROUNDS ?? 10);
const TIMEOUT_MS = 20_000;

type Sample = { page: string; ms: number; status: number };
const samples: Sample[] = [];

async function mintSessions() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Set DATABASE_URL to the TEST database");
  if (/supabase\.(co|com)/.test(url) && !process.env.I_KNOW_THIS_IS_LIVE) throw new Error("Refusing to create test sessions in a Supabase database");
  const sql = postgres(url, { max: 1, prepare: false });
  const users = await sql<{ id: number; member_id: number | null }[]>`
    select u.id, m.id as member_id from users u left join members m on m.user_id = u.id
    where u.active and not u.must_change_password order by u.id`;
  if (!users.length) throw new Error("No active users who have changed their password");
  const out: { cookie: string; memberId: number | null }[] = [];
  for (let i = 0; i < USERS; i++) {
    const u = users[i % users.length];
    const token = randomBytes(32).toString("base64url");
    await sql`insert into sessions (id, user_id, expires_at) values (${createHash("sha256").update(token).digest("hex")}, ${u.id}, now() + interval '1 day')`;
    out.push({ cookie: `cc_session=${token}`, memberId: u.member_id });
  }
  const memberIds = (await sql<{ id: number }[]>`select id from members where photo is not null`).map((r) => r.id);
  await sql.end();
  return { sessions: out, memberIds };
}

async function hit(cookie: string, path: string, label = path) {
  const t = performance.now();
  try {
    const r = await fetch(BASE + path, { headers: { cookie }, redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS) });
    await r.arrayBuffer();
    samples.push({ page: label, ms: performance.now() - t, status: r.status });
  } catch {
    samples.push({ page: label, ms: performance.now() - t, status: 0 });
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

function journey(memberIds: number[], me: number | null) {
  const other = pick(memberIds);
  return [
    ["/", "home"], ["/members", "members"], [`/members/${other}`, "member profile"],
    ...Array.from({ length: 6 }, () => [`/api/photo/${pick(memberIds)}?v=1`, "photo"]),
    ["/one-to-one", "one-to-ones"], ["/matches", "matches"], ["/leads", "leads"],
    ["/notifications", "notifications"], ["/business", "my business"], ["/dashboard", "dashboard"],
    ...(me ? [[`/api/photo/${me}?v=1`, "photo"]] : []),
  ] as [string, string][];
}

function report(title: string, from: number) {
  const rows = samples.slice(from);
  const by = new Map<string, Sample[]>();
  for (const s of rows) by.set(s.page, [...(by.get(s.page) ?? []), s]);
  const q = (xs: number[], p: number) => xs[Math.min(xs.length - 1, Math.floor(p * xs.length))];
  console.log(`\n${title}: ${rows.length} requests`);
  console.log("page".padEnd(16), "count".padStart(6), "median".padStart(8), "p95".padStart(8), "slowest".padStart(8), "failed".padStart(7));
  for (const [page, xs] of [["ALL", rows] as const, ...by]) {
    const ms = xs.map((s) => s.ms).sort((a, b) => a - b);
    const bad = xs.filter((s) => s.status === 0 || s.status >= 400).length;
    console.log(page.padEnd(16), String(xs.length).padStart(6), `${q(ms, 0.5).toFixed(0)}ms`.padStart(8), `${q(ms, 0.95).toFixed(0)}ms`.padStart(8), `${ms[ms.length - 1].toFixed(0)}ms`.padStart(8), String(bad).padStart(7));
  }
  const statuses = new Map<number, number>();
  rows.forEach((s) => statuses.set(s.status, (statuses.get(s.status) ?? 0) + 1));
  console.log("status codes:", Object.fromEntries(statuses));
}

async function main() {
  const { sessions, memberIds } = await mintSessions();
  console.log(`${USERS} members against ${BASE}`);

  // Phase 1: everyone browsing, 1 to 3 seconds between taps.
  const end = Date.now() + BROWSE_SECONDS * 1000;
  let mark = samples.length;
  await Promise.all(sessions.map(async (s, i) => {
    await sleep((i * 1000) / USERS); // members arrive over the first second
    while (Date.now() < end) {
      for (const [path, label] of journey(memberIds, s.memberId)) {
        if (Date.now() >= end) break;
        await hit(s.cookie, path, label);
        if (label !== "photo") await sleep(1000 + Math.random() * 2000);
      }
    }
  }));
  report(`Phase 1, ${USERS} members browsing for ${BROWSE_SECONDS}s`, mark);

  // Phase 2: everyone taps the same heavy page at the same moment, repeatedly.
  mark = samples.length;
  const heavy = ["/", "/one-to-one", "/members", "/dashboard", "/leads"];
  for (let r = 0; r < BURST_ROUNDS; r++) {
    const page = heavy[r % heavy.length];
    await Promise.all(sessions.map((s) => hit(s.cookie, page, page)));
  }
  report(`Phase 2, all ${USERS} members tapping at the same instant, ${BURST_ROUNDS} rounds`, mark);
}

main().catch((e) => { console.error(e); process.exit(1); });
