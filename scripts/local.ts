/**
 * One-command local preview with a private Postgres inside the project folder.
 *   npm run local
 * Reads INITIAL_PASSWORD and ADMIN_MOBILE from data/local.env (kept out of git).
 * On first run it loads data/members.csv and the photos in data/photos/.
 */
import EmbeddedPostgres from "embedded-postgres";
import { existsSync, readFileSync } from "fs";
import { spawn, spawnSync } from "child_process";
import { join } from "path";

const root = process.cwd();
const dataDir = join(root, ".localdb");
const PORT = 5544;
const env: Record<string, string> = { ...process.env } as Record<string, string>;
const envFile = join(root, "data", "local.env");
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m) env[m[1]] = m[2];
  }
}
env.DATABASE_URL = `postgres://postgres:local@localhost:${PORT}/champions`;

function run(cmd: string, args: string[]) {
  const r = spawnSync(cmd, args, { stdio: "inherit", env, shell: process.platform === "win32" });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")} failed`);
}

async function main() {
  const pg = new EmbeddedPostgres({ databaseDir: dataDir, user: "postgres", password: "local", port: PORT, persistent: true });
  const fresh = !existsSync(join(dataDir, "PG_VERSION"));
  if (fresh) await pg.initialise();
  await pg.start();
  if (fresh) await pg.createDatabase("champions");
  const stop = async () => { await pg.stop().catch(() => {}); process.exit(0); };
  process.on("SIGINT", stop); process.on("SIGTERM", stop);

  run("npx", ["tsx", "scripts/migrate.ts"]);
  const csv = join(root, "data", "members.csv");
  if (fresh && existsSync(csv)) run("npx", ["tsx", "scripts/seed-roster.ts", csv, join(root, "data", "photos")]);

  console.log("\n  Champions Connect is starting on http://localhost:3000\n  Press Ctrl+C to stop.\n");
  const next = spawn("npx", ["next", "dev", "-p", "3000"], { stdio: "inherit", env, shell: process.platform === "win32" });
  next.on("exit", stop);
}
main().catch(async (e) => { console.error(e); process.exit(1); });
