"use client";
import { useEffect, useRef, useState } from "react";
import type { ClashInfo } from "@/app/actions/one-to-ones";
import { Icon } from "@/components/icons";

/** Pop-up shown when a chosen time double-books either member. Picking a free time fills the form. */
export function ClashDialog({ clash, onPick, onClose }: { clash: ClashInfo; onPick?: (date: string, time: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-3 sm:items-center" onClick={onClose}>
      <div ref={ref} tabIndex={-1} role="alertdialog" aria-modal="true" aria-labelledby="clash-title" onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl outline-none">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-warn-soft text-warn"><Icon name="alert" size={20} /></span>
          <div className="min-w-0">
            <h2 id="clash-title" className="font-display text-[17px] font-extrabold leading-snug">{clash.title}</h2>
            <ul className="mt-1 space-y-0.5 text-sm text-mute">{clash.lines.map((l) => <li key={l}>{l}.</li>)}</ul>
          </div>
        </div>
        {clash.slots.length > 0 && onPick && (
          <>
            <p className="mt-4 text-xs font-bold text-navy">Free for both of you</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {clash.slots.map((s) => (
                <button key={s.date + s.time} type="button" onClick={() => onPick(s.date, s.time)} className="btn btn-soft px-2 text-[13px]">{s.label}</button>
              ))}
            </div>
          </>
        )}
        <button type="button" onClick={onClose} className="btn btn-navy mt-4 w-full">Choose another time</button>
      </div>
    </div>
  );
}

/** Server-detected clash (for example on Accept): shows once, then clears the ?clash flag. */
export function ClashNotice({ clash, href }: { clash: ClashInfo; href: string }) {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return <ClashDialog clash={clash} onClose={() => { setOpen(false); window.history.replaceState(null, "", href); }} />;
}
