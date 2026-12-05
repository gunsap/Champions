/**
 * Loads the chapter roster from a CSV and a folder of photos named by member ID (CNC-001.jpg).
 *   DATABASE_URL=... INITIAL_PASSWORD=... ADMIN_MOBILE=... npx tsx scripts/seed-roster.ts <members.csv> <photos-dir>
 * Member data is never committed to the repo: keep the CSV and photos outside it.
 */
import { readFileSync, existsSync } from "fs";
import { join } from "path";
import { eq } from "drizzle-orm";
import { db, schema } from "../src/db";
import { commitRows, type ImportRow } from "../src/lib/roster-import";

function parseCsv(text: string) {
  const out: string[][] = []; let row: string[] = []; let cell = ""; let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell); out.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); out.push(row); }
  return out.filter((r) => r.some(Boolean));
}

async function main() {
  const [csvPath, photoDir] = process.argv.slice(2);
  if (!csvPath) throw new Error("Usage: seed-roster.ts <members.csv> [photos-dir]");
  const table = parseCsv(readFileSync(csvPath, "utf8").replace(/^﻿/, ""));
  const head = table[0];
  const idx = (k: string) => head.indexOf(k);
  const rows: ImportRow[] = table.slice(1).map((r) => {
    const flags = r[idx("flags")] ?? "";
    const role = flags.match(/Head table: (President|Vice President|Treasurer)/)?.[1];
    const notes = flags.split("; ").filter((f) => f && !f.startsWith("Head table") && !f.startsWith("Chapter administrator")).join("; ");
    return {
      memberCode: r[idx("member_id")], fullName: r[idx("full_name")], mobile: r[idx("mobile")],
      category: r[idx("business_category")], company: r[idx("company")], chapterRole: role, notes: notes || undefined,
    };
  });
  const admin = (process.env.ADMIN_MOBILE ?? "").replace(/\D/g, "");
  const roles: Record<string, "admin"> = admin ? { [admin]: "admin" } : {};
  const res = await commitRows(rows, process.env.INITIAL_PASSWORD ?? "", { roles });
  console.log(`members created ${res.created}, updated ${res.updated}, logins ${res.logins}, skipped ${res.skipped.length}`);
  if (admin) await db.update(schema.users).set({ role: "admin" }).where(eq(schema.users.mobile, admin));

  if (photoDir) {
    let n = 0;
    for (const r of rows) {
      const f = join(photoDir, `${r.memberCode}.jpg`);
      if (!r.memberCode || !existsSync(f)) continue;
      await db.update(schema.members).set({ photo: readFileSync(f), photoMime: "image/jpeg", photoUpdatedAt: new Date() })
        .where(eq(schema.members.memberCode, r.memberCode));
      n++;
    }
    console.log(`photos loaded ${n}`);
  }
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
