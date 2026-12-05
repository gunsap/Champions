"use client";
import { useActionState, useState } from "react";
import { sendRequestAction, type RequestState } from "@/app/actions/matches";
import { Icon } from "./icons";

/** "I can help" on an Ask, or "Request introduction" on a Give. Opens a short optional note, then sends. */
export function HelpButton({ kind, targetId, ownerName, sent }: { kind: "can_help" | "intro_request"; targetId: number; ownerName: string; sent?: boolean }) {
  const [state, action, pending] = useActionState<RequestState, FormData>(sendRequestAction, undefined);
  const [open, setOpen] = useState(false);
  const label = kind === "can_help" ? "I can help" : "Request introduction";
  if (sent || state?.ok) {
    return <p className="flex items-center gap-1.5 text-sm font-semibold text-good"><Icon name="check" size={16} />{state?.ok ?? "Request sent"}</p>;
  }
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={`btn w-full ${kind === "can_help" ? "btn-primary" : "btn-navy"}`}>
        <Icon name={kind === "can_help" ? "hand" : "send"} size={17} />{label}
      </button>
    );
  }
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="targetId" value={targetId} />
      <label className="label" htmlFor={`msg-${kind}-${targetId}`}>Note to {ownerName} (optional)</label>
      <textarea id={`msg-${kind}-${targetId}`} name="message" rows={2} maxLength={500} className="field"
        placeholder={kind === "can_help" ? "Who you can introduce, and how" : "What you're looking for"} />
      {state?.error && <p role="alert" className="text-sm text-brand">{state.error}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setOpen(false)} className="btn btn-soft">Cancel</button>
        <button disabled={pending} className={`btn ${kind === "can_help" ? "btn-primary" : "btn-navy"}`}>{pending ? "Sending…" : "Send"}</button>
      </div>
    </form>
  );
}
