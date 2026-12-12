"use client";
import { useEffect } from "react";

/** If a page fails to load (for example on a weak mobile signal), offer a retry instead of a frozen screen. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div className="rounded-[18px] border border-line bg-white p-5 text-center">
      <p className="font-display text-lg font-bold">This page didn&apos;t load</p>
      <p className="mt-1 text-sm text-mute">Check your connection and try again.</p>
      <div className="mt-4 flex justify-center gap-2">
        <button onClick={() => reset()} className="rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white">Try again</button>
        <button onClick={() => window.location.reload()} className="rounded-xl border border-line px-4 py-2.5 text-sm font-bold">Reload app</button>
      </div>
    </div>
  );
}
