import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set. To preview on this computer, stop the server and run: npm run local");

const globalForDb = globalThis as unknown as { pg?: ReturnType<typeof postgres> };
const client = globalForDb.pg ?? postgres(url, {
  prepare: false, // keeps it compatible with Supabase's transaction pooler
  max: 5,
  // A hosted function can be frozen between requests while the pooler drops its idle
  // sockets. Reusing such a dead socket left pages waiting until the request timed out.
  // Close idle connections early, recycle old ones, and give up fast on a stuck connect
  // so the next try opens a fresh connection.
  idle_timeout: 20, // seconds
  max_lifetime: 60 * 5, // seconds
  connect_timeout: 10, // seconds
});
if (process.env.NODE_ENV !== "production") globalForDb.pg = client;

export const db = drizzle(client, { schema });
export { schema };
