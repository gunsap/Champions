import { requireUser } from "@/lib/auth";

export default async function Page() {
  await requireUser();
  return (
    <div className="space-y-3">
      <h1 className="font-display text-[26px] font-extrabold">Smart Matches</h1>
      <div className="card p-6">
        <p className="font-bold">Coming soon</p>
        <p className="mt-1 text-sm text-mute">Phase 2 brings your five Gives and five Asks. The app then scores every Give against every Ask in the chapter and shows your best matches here, with the reason for each one.</p>
      </div>
    </div>
  );
}
