/**
 * Runs on every Vercel build: applies database migrations, then creates the
 * first admin login if the database has no users yet (ADMIN_MOBILE + INITIAL_PASSWORD).
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import bcrypt from "bcryptjs";
import { sql } from "drizzle-orm";
import * as schema from "../src/db/schema";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) { console.log("DATABASE_URL not set: skipping migrations"); return; }
  const client = postgres(url, { prepare: false, max: 1 });
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  console.log("migrations applied");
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
