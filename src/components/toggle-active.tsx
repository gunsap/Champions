"use client";
import { useActionState } from "react";
import { setGiveActiveAction, setAskActiveAction, type ToggleState } from "@/app/actions/gives-asks";

export function ToggleActive({ kind, id, active }: { kind: "give" | "ask"; id: number; active: boolean }) {
  const [state, action, pending] = useActionState<ToggleState, FormData>(kind === "give" ? setGiveActiveAction : setAskActiveAction, undefined);
  return (
    <form action={action} className="flex-1">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="active" value={String(!active)} />
      <button disabled={pending} className="btn btn-soft w-full">{pending ? "…" : active ? "Make inactive" : "Make active"}</button>
      {state?.error && <p role="alert" className="mt-1 text-xs font-semibold text-brand">{state.error}</p>}
    </form>
  );
}
