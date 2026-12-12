import Link from "@/components/link";
import { after } from "next/server";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/db";
import { Suspense } from "react";
import { BottomNav } from "@/components/bottom-nav";
import { NavProgress } from "@/components/nav-progress";
import { Avatar } from "@/components/avatar";
import { Icon } from "@/components/icons";
import { unreadNotifications } from "@/lib/match-queries";
import { runDueReminders } from "@/lib/one-to-ones";
import { runFollowUpReminders } from "@/lib/leads";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  // Run independent queries together: each round trip to the database costs time.
  const [me, unread] = await Promise.all([
    user.memberId
      ? db.select({ id: schema.members.id, fullName: schema.members.fullName, v: schema.members.photoUpdatedAt })
          .from(schema.members).where(eq(schema.members.id, user.memberId)).limit(1).then((r) => r[0] ?? null)
      : Promise.resolve(null),
    user.memberId ? unreadNotifications(user.memberId) : Promise.resolve(0),
  ]);
  // Reminders write to the database; do that after the page is sent so taps aren't kept waiting.
  const memberId = user.memberId;
  if (memberId) {
    after(() => Promise.all([runDueReminders(memberId), runFollowUpReminders(memberId)]).catch((e) => console.error("reminders", e)));
  }
  return (
    <div className="min-h-dvh pb-24">
      <Suspense fallback={null}><NavProgress /></Suspense>
      <header className="safe-top sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center justify-between px-4 pb-3">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-brand font-display text-[13px] font-extrabold text-white">CN</span>
            <span className="leading-tight">
              <span className="block font-display text-base font-extrabold">Champions</span>
              <span className="block text-[11px] text-mute">BNI Chennai North</span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/notifications" className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-line text-ink" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}>
              <Icon name="bell" size={20} />
              {unread > 0 && <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-[11px] font-bold text-white">{unread > 9 ? "9+" : unread}</span>}
            </Link>
            <Link href="/business" aria-label="My profile and settings">
              {me ? <Avatar memberId={me.id} name={me.fullName} hasPhoto={!!me.v} version={me.v?.getTime()} size={40} /> :
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy text-white"><Icon name="shield" size={20} /></span>}
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-xl px-4 pt-4">{children}</main>
      <BottomNav />
    </div>
  );
}
