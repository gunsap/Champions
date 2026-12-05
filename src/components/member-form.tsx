"use client";
import { useActionState, useRef, useState, startTransition } from "react";
import { saveMemberAction, type SaveState } from "@/app/actions/members";
import { resizeImage } from "./resize-image";

export type MemberFormValues = {
  id: number; fullName: string; mobile: string | null; category: string | null; company: string | null;
  chapterRole: string | null; status: "active" | "inactive"; reviewFlags: string | null;
  designation: string | null; description: string | null; productsServices: string | null; email: string | null;
  website: string | null; location: string | null; yearsInBusiness: number | null; preferredReferrals: string | null;
  showMobile: boolean; showEmail: boolean; photoUrl: string | null;
};

function Field({ id, label, children, hint }: { id: string; label: string; children: React.ReactNode; hint?: string }) {
  return <div><label htmlFor={id} className="label">{label}</label>{children}{hint && <p className="mt-1 text-xs text-mute">{hint}</p>}</div>;
}

export function MemberForm({ v, admin, categories }: { v: MemberFormValues; admin: boolean; categories: string[] }) {
  const [state, action, pending] = useActionState<SaveState, FormData>(saveMemberAction, undefined);
  const [preview, setPreview] = useState<string | null>(v.photoUrl);
  const [resizing, setResizing] = useState(false);
  const photoBlob = useRef<Blob | null>(null);

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setResizing(true);
    try {
      const b = await resizeImage(f);
      photoBlob.current = b;
      setPreview(URL.createObjectURL(b));
    } finally { setResizing(false); }
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.delete("photoPick");
    if (photoBlob.current) fd.set("photo", photoBlob.current, "photo.jpg");
    startTransition(() => action(fd));
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <input type="hidden" name="memberId" value={v.id} />
      <div className="card flex items-center gap-4 p-4">
        {preview
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={preview} alt="" className="h-20 w-20 flex-none rounded-2xl object-cover" />
          : <div className="flex h-20 w-20 flex-none items-center justify-center rounded-2xl bg-canvas text-xs text-mute">No photo</div>}
        <div>
          <label htmlFor="photoPick" className="btn btn-soft cursor-pointer">{resizing ? "Preparing…" : preview ? "Change photo" : "Add photo"}</label>
          <input id="photoPick" name="photoPick" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={onPhoto} />
          <p className="mt-1 text-xs text-mute">A clear, professional head-and-shoulders photo.</p>
        </div>
      </div>

      {admin && (
        <div className="card space-y-4 p-4">
          <h2 className="font-display text-[15px] font-bold">Admin details</h2>
          <Field id="fullName" label="Full name"><input id="fullName" name="fullName" defaultValue={v.fullName} className="field" required /></Field>
          <Field id="mobile" label="Mobile number (login ID)"><input id="mobile" name="mobile" inputMode="tel" defaultValue={v.mobile ?? ""} className="field" /></Field>
          <Field id="category" label="Business category">
            <input id="category" name="category" list="cat-list" defaultValue={v.category ?? ""} className="field" />
            <datalist id="cat-list">{categories.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          <Field id="company" label="Company"><input id="company" name="company" defaultValue={v.company ?? ""} className="field" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="chapterRole" label="Head table role">
              <select id="chapterRole" name="chapterRole" defaultValue={v.chapterRole ?? ""} className="field">
                <option value="">None</option><option>President</option><option>Vice President</option><option>Treasurer</option>
              </select>
            </Field>
            <Field id="status" label="Membership">
              <select id="status" name="status" defaultValue={v.status} className="field"><option value="active">Active</option><option value="inactive">Inactive</option></select>
            </Field>
          </div>
          <Field id="reviewFlags" label="Review notes" hint="Visible to the head table and admin only.">
            <textarea id="reviewFlags" name="reviewFlags" defaultValue={v.reviewFlags ?? ""} rows={2} className="field" />
          </Field>
        </div>
      )}

      <div className="card space-y-4 p-4">
        <h2 className="font-display text-[15px] font-bold">Business details</h2>
        {!admin && <p className="text-xs text-mute">Name, mobile, category and company are managed by the chapter admin.</p>}
        <Field id="designation" label="Designation"><input id="designation" name="designation" defaultValue={v.designation ?? ""} placeholder="Founder, Director…" className="field" /></Field>
        <Field id="description" label="Short business description"><textarea id="description" name="description" defaultValue={v.description ?? ""} rows={3} maxLength={600} className="field" /></Field>
        <Field id="productsServices" label="Products and services"><textarea id="productsServices" name="productsServices" defaultValue={v.productsServices ?? ""} rows={3} className="field" /></Field>
        <Field id="preferredReferrals" label="Preferred referrals" hint="Who is a great referral for you?"><textarea id="preferredReferrals" name="preferredReferrals" defaultValue={v.preferredReferrals ?? ""} rows={2} className="field" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field id="location" label="Business location"><input id="location" name="location" defaultValue={v.location ?? ""} className="field" /></Field>
          <Field id="yearsInBusiness" label="Years in business"><input id="yearsInBusiness" name="yearsInBusiness" inputMode="numeric" defaultValue={v.yearsInBusiness ?? ""} className="field" /></Field>
        </div>
        <Field id="email" label="Email"><input id="email" name="email" type="email" defaultValue={v.email ?? ""} className="field" /></Field>
        <Field id="website" label="Website"><input id="website" name="website" defaultValue={v.website ?? ""} placeholder="www.example.com" className="field" /></Field>
      </div>

      <div className="card space-y-3 p-4">
        <h2 className="font-display text-[15px] font-bold">Who can see my contact details</h2>
        <label className="flex min-h-11 items-center justify-between gap-3"><span>Show my mobile number to members</span><input type="checkbox" name="showMobile" defaultChecked={v.showMobile} className="h-5 w-5 accent-[#C8102E]" /></label>
        <label className="flex min-h-11 items-center justify-between gap-3"><span>Show my email to members</span><input type="checkbox" name="showEmail" defaultChecked={v.showEmail} className="h-5 w-5 accent-[#C8102E]" /></label>
        <p className="text-xs text-mute">The head table and admin can always see them.</p>
      </div>

      {state?.error && <p role="alert" className="rounded-xl bg-brand-soft px-3 py-2 text-sm font-medium text-brand">{state.error}</p>}
      {state?.ok && <p role="status" className="rounded-xl bg-good-soft px-3 py-2 text-sm font-medium text-good">{state.ok}</p>}
      <button disabled={pending || resizing} className="btn btn-primary sticky bottom-24 w-full shadow-lg">{pending ? "Saving…" : "Save profile"}</button>
    </form>
  );
}
