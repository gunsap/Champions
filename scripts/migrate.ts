/**
 * Runs on every Vercel build: applies database migrations, then creates the
 * first admin login if the database has no users yet (ADMIN_MOBILE + INITIAL_PASSWORD).
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import bcrypt from "bcryptjs";
import { readFileSync } from "fs";
import { sql } from "drizzle-orm";
import * as schema from "../src/db/schema";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) { console.log("DATABASE_URL not set: skipping migrations"); return; }
  // Supabase's transaction pooler (port 6543) is right for the running app but not for schema changes.
  // Migrations use the session pooler (5432) on the same host, with no statement time limit.
  const migrateUrl = url.replace(/(pooler\.supabase\.com):6543\//, "$1:5432/");
  const client = postgres(migrateUrl, { prepare: false, max: 1, connection: { statement_timeout: 0 }, connect_timeout: 30 });
  const db = drizzle(client, { schema });
  const journal = JSON.parse(readFileSync("./drizzle/meta/_journal.json", "utf8")) as { entries: { when: number }[] };
  const latest = Math.max(...journal.entries.map((e) => e.when));
  const applied = await client`select max(created_at)::bigint as at from drizzle.__drizzle_migrations`.then((r) => Number(r[0]?.at ?? 0)).catch(() => 0);
  if (applied >= latest) console.log("database already up to date");
  else { await migrate(db, { migrationsFolder: "./drizzle" }); console.log("migrations applied"); }
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.users);
  const mobile = (process.env.ADMIN_MOBILE ?? "").replace(/\D/g, "");
  const pw = process.env.INITIAL_PASSWORD ?? "";
  if (n === 0 && /^\d{10}$/.test(mobile) && pw.length >= 6) {
    await db.insert(schema.users).values({ mobile, passwordHash: await bcrypt.hash(pw, 12), role: "admin", mustChangePassword: true });
    console.log("first admin login created");
  }
  await client.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
