import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set. To preview on this computer, stop the server and run: npm run local");

const globalForDb = globalThis as unknown as { pg?: ReturnType<typeof postgres> };
const client = globalForDb.pg ?? postgres(url, {
  prepare: false, // keeps it compatible with Supabase's transaction pooler
  // THE HANG: when every connection was busy, the driver sent the next query down a busy
  // connection without waiting for the answer ("pipelining"). Supabase's transaction pooler
  // (Supavisor) loses such queries: the database sat waiting mid-query for ever, the page
  // never arrived, and each stuck query also took one of the pooler's few database
  // connections away from everybody else. One query per connection at a time avoids it.
  max_pipeline: 1,
  // A page opens several queries at once (the one-to-ones page runs eight), and up to 60
  // members can be on the app together; queries wait their turn for a free connection.
  max: 8,
  // Backstop: no query, or wait for a connection, may take longer than this. A query that
  // runs out of time is cancelled and the page shows "Try again" instead of spinning for ever;
  // if the pooler doesn't answer the cancel, the connection is dropped and a fresh one opened.
  query_timeout: 15, // seconds
  // A hosted function can be frozen between requests while the pooler drops its idle
  // sockets. Close idle connections early, recycle old ones, and give up fast on a stuck connect.
  idle_timeout: 20, // seconds
  max_lifetime: 60 * 5, // seconds
  connect_timeout: 10, // seconds
});
if (process.env.NODE_ENV !== "production") globalForDb.pg = client;

export const db = drizzle(client, { schema });
export { schema };
