"use client";
import { useState } from "react";
import { uploadPhotoAction } from "@/app/actions/admin";
import { resizeImage } from "@/components/resize-image";

type M = { id: number; code: string; name: string; mobile: string | null; hasPhoto: boolean };
type Item = { file: File; url: string; memberId: string; status: "ready" | "uploading" | "done" | "error"; msg?: string };

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

function guess(file: string, members: M[]): string {
  const base = file.replace(/\.[^.]+$/, "");
  const digits = base.replace(/\D/g, "");
  const code = base.match(/cnc[-_ ]?(\d{1,4})/i);
  if (code) { const m = members.find((x) => Number(x.code.replace(/\D/g, "")) === Number(code[1])); if (m) return String(m.id); }
  if (digits.length >= 10) { const m = members.find((x) => x.mobile && digits.endsWith(x.mobile)); if (m) return String(m.id); }
  const n = norm(base);
  const exact = members.find((x) => norm(x.name) === n);
  if (exact) return String(exact.id);
  const part = members.filter((x) => n.includes(norm(x.name)) || norm(x.name).includes(n));
  return part.length === 1 ? String(part[0].id) : "";
}

export function PhotoMapper({ members }: { members: M[] }) {
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, 120);
    setItems(files.map((f) => ({ file: f, url: URL.createObjectURL(f), memberId: guess(f.name, members), status: "ready" })));
  };
  const set = (i: number, patch: Partial<Item>) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const uploadAll = async () => {
    setBusy(true);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.memberId || it.status === "done") continue;
      set(i, { status: "uploading" });
      try {
        const fd = new FormData();
        fd.set("memberId", it.memberId);
        fd.set("photo", await resizeImage(it.file), "photo.jpg");
        const r = await uploadPhotoAction(fd);
        set(i, r.ok ? { status: "done" } : { status: "error", msg: r.error });
      } catch { set(i, { status: "error", msg: "Upload failed" }); }
    }
    setBusy(false);
  };
  const assigned = items.filter((i) => i.memberId).length;
  const dupes = new Set(items.map((i) => i.memberId).filter((id, k, a) => id && a.indexOf(id) !== k));

  return (
    <div className="space-y-3">
      <div className="card space-y-2 p-4">
        <label htmlFor="photos" className="label">Choose photos (up to 120)</label>
        <input id="photos" type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={pick} className="field" />
        <p className="text-xs text-mute">Name files by member ID (CNC-012.jpg), mobile number or member name and they are matched automatically. Check each match below.</p>
      </div>
      {items.length > 0 && (
        <>
          <p className="text-sm text-mute">{assigned} of {items.length} matched{dupes.size ? `, ${dupes.size} member(s) picked twice` : ""}.</p>
          <ul className="space-y-2">
            {items.map((it, i) => (
              <li key={i} className={`card flex items-center gap-3 p-2.5 ${dupes.has(it.memberId) ? "border-warn" : ""}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={it.url} alt="" className="h-14 w-14 flex-none rounded-xl object-cover" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs text-mute">{it.file.name}</div>
                  <select aria-label={`Member for ${it.file.name}`} value={it.memberId} onChange={(e) => set(i, { memberId: e.target.value, status: "ready" })} className="field mt-1 min-h-10 py-1.5 text-sm" disabled={it.status === "done"}>
                    <option value="">Choose member…</option>
                    {members.map((m) => <option key={m.id} value={m.id}>{m.name}{m.hasPhoto ? " (has photo)" : ""}</option>)}
                  </select>
                </div>
                <span className={`chip flex-none ${it.status === "done" ? "bg-good-soft text-good" : it.status === "error" ? "bg-brand-soft text-brand" : "bg-canvas text-mute"}`}>
                  {it.status === "done" ? "Saved" : it.status === "uploading" ? "…" : it.status === "error" ? (it.msg ?? "Error") : it.memberId ? "Ready" : "Unmatched"}
                </span>
              </li>
            ))}
          </ul>
          <button onClick={uploadAll} disabled={busy || !assigned} className="btn btn-primary sticky bottom-24 w-full shadow-lg">{busy ? "Uploading…" : `Save ${assigned} photos`}</button>
        </>
      )}
    </div>
  );
}
