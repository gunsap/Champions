"use client";
import { useActionState } from "react";
import { saveThresholdsAction, recomputeAction, type ThresholdState } from "@/app/actions/matches";
import type { Thresholds } from "@/lib/match-core";

export function ThresholdForm({ t }: { t: Thresholds }) {
  const [state, action, pending] = useActionState<ThresholdState, FormData>(saveThresholdsAction, undefined);
  const [rState, rAction, rPending] = useActionState<ThresholdState, FormData>(recomputeAction, undefined);
  const rows: [keyof Thresholds, string, string][] = [["excellent", "Excellent from", "Shown first, highlighted green"], ["strong", "Strong from", "Good fit"], ["potential", "Potential from", "Lowest score that counts as a match"]];
  return (
    <div className="space-y-3">
      <form action={action} className="card space-y-3 p-4">
        {rows.map(([k, l, hint]) => (
          <div key={k} className="flex items-center gap-3">
            <label htmlFor={k} className="flex-1"><span className="block text-sm font-bold">{l}</span><span className="block text-xs text-mute">{hint}</span></label>
            <input id={k} name={k} type="number" min={1} max={100} defaultValue={t[k]} className="field w-24 text-right" /><span className="text-sm text-mute">%</span>
          </div>
        ))}
        {state?.error && <p role="alert" className="text-sm font-semibold text-brand">{state.error}</p>}
        {state?.ok && <p className="text-sm font-semibold text-good">{state.ok}</p>}
        <button disabled={pending} className="btn btn-primary w-full">{pending ? "Saving and recalculating…" : "Save thresholds"}</button>
      </form>
      <form action={rAction} className="card space-y-2 p-4">
        <p className="text-sm text-mute">Matches update automatically when a Give or Ask changes. Recalculate everything after bulk changes, such as activating members.</p>
        {rState?.ok && <p className="text-sm font-semibold text-good">{rState.ok}</p>}
        <button disabled={rPending} className="btn btn-soft w-full">{rPending ? "Recalculating…" : "Recalculate all matches"}</button>
      </form>
    </div>
  );
}
