"use client";
import { useState, useTransition } from "react";
import Link from "@/components/link";
import { parseImportAction, recheckRowsAction, commitImportAction } from "@/app/actions/admin";
import type { CheckedRow, ImportResult } from "@/lib/roster-import";

const COLS: { key: "fullName" | "mobile" | "category" | "company" | "chapterRole"; label: string; w: string }[] = [
  { key: "fullName", label: "Name", w: "min-w-[150px]" },
  { key: "mobile", label: "Mobile", w: "min-w-[120px]" },
  { key: "category", label: "Category", w: "min-w-[150px]" },
  { key: "company", label: "Company", w: "min-w-[150px]" },
  { key: "chapterRole", label: "Head table", w: "min-w-[110px]" },
];

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

export function Importer() {
  const [rows, setRows] = useState<CheckedRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [pending, start] = useTransition();
  const [dirty, setDirty] = useState(false);

  const upload = (fd: FormData) => start(async () => {
    setError(null); setResult(null);
    const r = await parseImportAction(fd);
    if (r.error) setError(r.error); else { setRows(r.rows ?? []); setDirty(false); }
  });
  const edit = (i: number, k: string, v: string) => { setRows((rs) => rs!.map((r, j) => (j === i ? { ...r, [k]: v } : r))); setDirty(true); };
  const recheck = () => start(async () => { setRows(await recheckRowsAction(rows!)); setDirty(false); });
  const commit = () => start(async () => {
    const r = await commitImportAction(rows!);
    if (r.error) setError(r.error); else { setResult(r.result!); setRows(null); }
  });

  if (result) return (
    <div className="card space-y-3 p-5">
      <h2 className="font-display text-xl font-extrabold">Import finished</h2>
      <p>{plural(result.created, "member")} added, {result.updated} updated, {plural(result.logins, "login")} created.</p>
      {result.loginsWaiting > 0 && <p className="text-sm text-warn">{plural(result.loginsWaiting, "member")} still need a login because the starting password is not set on the server. Create them from Users and logins.</p>}
      {result.skipped.length > 0 && <p className="text-sm text-brand">{result.skipped.length} rows skipped: {result.skipped.map((s) => s.reason).join(", ")}</p>}
      <div className="flex gap-2"><Link href="/admin/photos" className="btn btn-primary">Map photos next</Link><Link href="/admin" className="btn btn-soft">Admin</Link></div>
    </div>
  );

  const problems = rows?.filter((r) => r.issues.length).length ?? 0;
  return (
    <div className="space-y-3">
      <form action={upload} className="card space-y-3 p-4">
        <label htmlFor="file" className="label">Excel (.xlsx) or CSV file</label>
        <input id="file" name="file" type="file" accept=".xlsx,.csv" className="field" required />
        <p className="text-xs text-mute">First row: column names. Recognised: Member ID, Name, Mobile, Category, Company, Role, Designation, Email, Website, Location, Notes.</p>
        <button disabled={pending} className="btn btn-navy w-full">{pending && !rows ? "Reading…" : "Preview"}</button>
      </form>
      {error && <p role="alert" className="rounded-xl bg-brand-soft px-3 py-2 text-sm font-medium text-brand">{error}</p>}
      {rows && (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="chip bg-good-soft text-good">{rows.filter((r) => r.fullName && r.action === "create").length} new</span>
            <span className="chip bg-canvas text-ink">{plural(rows.filter((r) => r.fullName && r.action === "update").length, "update")}</span>
            {rows.some((r) => !r.fullName) && <span className="chip bg-brand-soft text-brand">{rows.filter((r) => !r.fullName).length} skipped</span>}
            <span className={`chip ${problems ? "bg-warn-soft text-warn" : "bg-canvas text-mute"}`}>{problems} with notes</span>
          </div>
          <div className="card overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead><tr className="bg-canvas text-left text-xs text-mute"><th className="p-2">#</th>{COLS.map((c) => <th key={c.key} className="p-2">{c.label}</th>)}<th className="p-2 min-w-[180px]">Checks</th></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className={`border-t border-line align-top ${r.issues.length ? "bg-warn-soft/40" : ""}`}>
                    <td className="p-2 text-xs text-mute">{i + 1}</td>
                    {COLS.map((c) => (
                      <td key={c.key} className={`p-1 ${c.w}`}>
                        <input aria-label={`${c.label} row ${i + 1}`} value={(r[c.key] as string) ?? ""} onChange={(e) => edit(i, c.key, e.target.value)} className="w-full rounded-lg border border-transparent bg-transparent px-1.5 py-1.5 text-sm hover:border-line focus:border-navy focus:bg-white" />
                      </td>
                    ))}
                    <td className="p-2 text-xs">
                      <span className={`chip mb-1 ${r.action === "create" ? "bg-good-soft text-good" : "bg-canvas"}`}>{r.action === "create" ? "New" : "Update"}</span>
                      {r.issues.map((x) => <div key={x} className="text-warn">{x}</div>)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="pb-16 text-xs text-mute">Rows with notes still import; the notes are saved for review. Rows without a name are skipped. A shared mobile number gets one login only.</p>
          <div className="sticky bottom-24 flex gap-2">
            {dirty && <button onClick={recheck} disabled={pending} className="btn btn-soft flex-1 shadow">Check again</button>}
            <button onClick={commit} disabled={pending || dirty} className="btn btn-primary flex-1 shadow-lg">{pending ? "Working…" : `Import ${plural(rows.filter((r) => r.fullName).length, "member")}`}</button>
          </div>
        </>
      )}
    </div>
  );
}
