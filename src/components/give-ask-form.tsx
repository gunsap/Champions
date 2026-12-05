"use client";
import { useActionState, useState } from "react";
import { saveGiveAction, saveAskAction, type FormState } from "@/app/actions/gives-asks";

export type GiveAskValues = {
  id?: number; title?: string | null; description?: string | null; industry?: string | null; category?: string | null;
  targetDesignation?: string | null; geography?: string | null; keywords?: string | null;
  targetCompanyType?: string | null; assistanceType?: string | null; availability?: string | null;
  targetCompany?: string | null; expectedIntro?: string | null; priority?: string | null; requiredBy?: string | null;
};
type Options = { industries: string[]; designations: string[]; companyTypes: string[]; assistance: string[]; categories: string[] };

const EXAMPLES = {
  give: ["I can introduce you to automobile manufacturers", "I can connect you with pharma procurement heads", "I can introduce you to hospital administrators"],
  ask: ["Looking for CFO contacts in manufacturing companies", "Need introductions to pharma manufacturing companies", "Looking for real estate promoters"],
};

export function GiveAskForm({ kind, v, memberId, back, options }: { kind: "give" | "ask"; v: GiveAskValues; memberId: number; back: string; options: Options }) {
  const [state, action, pending] = useActionState<FormState, FormData>(kind === "give" ? saveGiveAction : saveAskAction, undefined);
  const [more, setMore] = useState(!!(v.description || v.keywords || v.geography || v.category || v.availability || v.expectedIntro || v.requiredBy || v.targetCompany || v.targetCompanyType));
  const [title, setTitle] = useState(v.title ?? "");
  const fe = state?.fieldErrors ?? {};
  const err = (k: string) => fe[k] && <p className="mt-1 text-xs font-semibold text-brand">{fe[k]}</p>;
  const isGive = kind === "give";

  return (
    <form action={action} className="space-y-3">
      {v.id && <input type="hidden" name="id" value={v.id} />}
      <input type="hidden" name="memberId" value={memberId} />
      <input type="hidden" name="back" value={back} />
      <datalist id="dl-industry">{options.industries.map((x) => <option key={x} value={x} />)}</datalist>
      <datalist id="dl-desig">{options.designations.map((x) => <option key={x} value={x} />)}</datalist>
      <datalist id="dl-ctype">{options.companyTypes.map((x) => <option key={x} value={x} />)}</datalist>
      <datalist id="dl-cat">{options.categories.map((x) => <option key={x} value={x} />)}</datalist>

      <section className="card space-y-4 p-4">
        <div>
          <label htmlFor="title" className="label">{isGive ? "What can you offer?" : "What are you looking for?"}</label>
          <textarea id="title" name="title" rows={2} required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)}
            className="field" placeholder={EXAMPLES[kind][0]} aria-invalid={!!fe.title} />
          <div className="mt-1 flex justify-between text-xs text-mute"><span>One line, in plain words.</span><span>{title.length}/120</span></div>
          {err("title")}
          {!v.id && !title && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {EXAMPLES[kind].map((x) => <button type="button" key={x} onClick={() => setTitle(x)} className="chip border border-line bg-white text-left font-medium text-mute">{x}</button>)}
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="industry" className="label">Industry</label>
            <input id="industry" name="industry" list="dl-industry" defaultValue={v.industry ?? ""} className="field" placeholder="e.g. Pharma" />
            {err("industry")}
          </div>
          <div>
            <label htmlFor="targetDesignation" className="label">{isGive ? "Contacts you know" : "Who to meet"}</label>
            <input id="targetDesignation" name="targetDesignation" list="dl-desig" defaultValue={v.targetDesignation ?? ""} className="field" placeholder="e.g. CFO" />
            {err("targetDesignation")}
          </div>
        </div>
        {isGive ? (
          <div>
            <label htmlFor="assistanceType" className="label">Type of help</label>
            <select id="assistanceType" name="assistanceType" defaultValue={v.assistanceType ?? "Introduction"} className="field">
              {options.assistance.map((x) => <option key={x}>{x}</option>)}
            </select>
          </div>
        ) : (
          <fieldset>
            <legend className="label">Priority</legend>
            <div className="grid grid-cols-3 gap-2">
              {(["high", "medium", "low"] as const).map((p) => (
                <label key={p} className="relative">
                  <input type="radio" name="priority" value={p} defaultChecked={(v.priority ?? "medium") === p} className="peer sr-only" />
                  <span className="btn btn-soft w-full capitalize peer-checked:bg-navy peer-checked:text-white peer-focus-visible:ring-2">{p}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </section>

      {!more ? (
        <button type="button" onClick={() => setMore(true)} className="w-full text-center text-sm font-bold text-navy">+ Add details (better matches)</button>
      ) : (
        <section className="card space-y-4 p-4">
          <div>
            <label htmlFor="description" className="label">Details</label>
            <textarea id="description" name="description" rows={3} maxLength={800} defaultValue={v.description ?? ""} className="field"
              placeholder={isGive ? "Who exactly you know and how you can introduce them" : "Context, the kind of company, what a good introduction looks like"} />
            {err("description")}
          </div>
          <div>
            <label htmlFor="keywords" className="label">Keywords</label>
            <input id="keywords" name="keywords" defaultValue={v.keywords ?? ""} className="field" placeholder="pharma, procurement, API manufacturers" />
            <p className="mt-1 text-xs text-mute">Separate with commas. These drive matching most.</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="category" className="label">{isGive ? "Business category" : "Category needed"}</label>
              <input id="category" name="category" list="dl-cat" defaultValue={v.category ?? ""} className="field" placeholder={isGive ? "Optional" : "e.g. Banker"} />
            </div>
            <div>
              <label htmlFor="geography" className="label">Geography</label>
              <input id="geography" name="geography" defaultValue={v.geography ?? ""} className="field" placeholder="e.g. Chennai" />
            </div>
          </div>
          {isGive ? (
            <>
              <div>
                <label htmlFor="targetCompanyType" className="label">Company type</label>
                <input id="targetCompanyType" name="targetCompanyType" list="dl-ctype" defaultValue={v.targetCompanyType ?? ""} className="field" placeholder="e.g. Manufacturing unit" />
              </div>
              <div>
                <label htmlFor="availability" className="label">When you can help</label>
                <input id="availability" name="availability" defaultValue={v.availability ?? ""} className="field" placeholder="e.g. Weekday evenings, by phone" />
              </div>
            </>
          ) : (
            <>
              <div>
                <label htmlFor="targetCompany" className="label">Target company or type</label>
                <input id="targetCompany" name="targetCompany" list="dl-ctype" defaultValue={v.targetCompany ?? ""} className="field" placeholder="A name, or a type like MSME" />
              </div>
              <div>
                <label htmlFor="expectedIntro" className="label">Ideal introduction</label>
                <input id="expectedIntro" name="expectedIntro" defaultValue={v.expectedIntro ?? ""} className="field" placeholder="e.g. A warm call introduction" />
              </div>
              <div>
                <label htmlFor="requiredBy" className="label">Needed by</label>
                <input id="requiredBy" name="requiredBy" type="date" defaultValue={v.requiredBy ?? ""} className="field" />
                {err("requiredBy")}
              </div>
            </>
          )}
        </section>
      )}

      {state?.error && <p role="alert" className="rounded-xl bg-brand-soft p-3 text-sm font-semibold text-brand">{state.error}</p>}
      <button disabled={pending} className="btn btn-primary w-full">{pending ? "Saving and matching…" : v.id ? "Save changes" : isGive ? "Publish Give" : "Publish Ask"}</button>
    </form>
  );
}
