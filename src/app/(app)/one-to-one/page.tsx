import { requireUser } from "@/lib/auth";

export default async function Page() {
  await requireUser();
  return (
    <div className="space-y-3">
      <h1 className="font-display text-[26px] font-extrabold">One-to-One</h1>
      <div className="card p-6">
        <p className="font-bold">Coming soon</p>
        <p className="mt-1 text-sm text-mute">Phase 3 brings one-to-one requests, a week calendar, reminders and a simple form to record what came out of each meeting.</p>
      </div>
    </div>
  );
}
