import Link from "@/components/link";
import { requireUser, isLeadership, canManageDues } from "@/lib/auth";
import { myOpenDues } from "@/lib/dues";
import { inr } from "@/lib/time";
import { logoutAction } from "@/app/actions/auth";
import { Icon, type IconName } from "@/components/icons";
import { slotCounts } from "@/lib/gives-asks";
import { followUpCounts } from "@/lib/leads";

function Row({ href, icon, title, sub, soon }: { href?: string; icon: IconName; title: string; sub: string; soon?: string }) {
  const inner = (
    <>
      <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-canvas text-navy"><Icon name={icon} size={20} /></span>
      <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold">{title}</span><span className="block text-xs text-mute">{sub}</span></span>
      {soon ? <span className="chip bg-canvas text-mute">{soon}</span> : <Icon name="chev" size={18} className="text-mute" />}
    </>
  );
  return href && !soon ? <Link href={href} className="flex items-center gap-3 p-3.5">{inner}</Link> : <div className="flex items-center gap-3 p-3.5 opacity-70">{inner}</div>;
}

export default async function Business() {
  const user = await requireUser();
  const lead = isLeadership(user);
  const slots = user.memberId ? await slotCounts(user.memberId) : null;
  const fus = user.memberId ? await followUpCounts(user.memberId) : null;
  const dues = user.memberId ? await myOpenDues(user.memberId) : null;
  return (
    <div className="space-y-3">
      <h1 className="font-display text-[26px] font-extrabold">My Business</h1>
      <section className="card divide-y divide-line">
        {user.memberId && <Row href={`/members/${user.memberId}`} icon="users" title="My profile" sub="How other members see you" />}
        {user.memberId && <Row href="/business/profile" icon="edit" title="Edit my profile" sub="Photo, description, contact and visibility" />}
        {user.memberId && <Row href="/business/gives" icon="hand" title="My Gives" sub={`${slots?.gives.active ?? 0} of 5 active · what you can offer`} />}
        {user.memberId && <Row href="/business/asks" icon="search" title="My Asks" sub={`${slots?.asks.active ?? 0} of 5 active · introductions you want`} />}
        {user.memberId && <Row href="/matches/requests" icon="link" title="Connection requests" sub="“I can help” offers and introduction requests" />}
        {user.memberId && <Row href="/leads" icon="brief" title="My leads" sub="Pipeline from referral to customer" />}
        {user.memberId && <Row href="/follow-ups" icon="cal" title="My follow-ups" sub={fus ? `${fus.overdue} overdue · ${fus.today} today` : ""} />}
        {user.memberId && <Row href="/dues/mine" icon="rupee" title="My dues" sub={dues?.total ? `${inr(dues.total)} pending` : "Meeting fee and renewal: all paid"} />}
        {user.memberId && <Row href="/one-to-one?tab=history" icon="cal" title="My one-to-one history" sub="Past meetings and their outcomes" />}
      </section>
      <section className="card divide-y divide-line">
        <div className="px-3.5 pt-3 text-xs font-bold text-navy">Chapter</div>
        {user.memberId && <Row href="/dashboard" icon="chart" title="My dashboard" sub="Your activity, pipeline and engagement score" />}
        {lead && <Row href="/dues" icon="rupee" title={canManageDues(user) ? "Dues and payments" : "Chapter dues"} sub={canManageDues(user) ? "Pending renewals, quarterly fee, record payments" : "Who has paid the quarterly fee and renewals"} />}
        {lead && <Row href="/dashboard/chapter" icon="chart" title="Chapter dashboard" sub="Chapter totals, funnel and member leaderboard" />}
        <Row href="/meetings" icon="users" title="Weekly meetings" sub="Agenda, attendance, visitors and weekly summary" />
        <Row href="/stories" icon="star" title="Success stories" sub="Referrals that became business" />
        <Row href="/announcements" icon="megaphone" title="Announcements" sub="News from the head table" />
        <Row href="/recognition" icon="star" title="Monthly recognition" sub="This month's chapter awards" />
        <Row href="/dashboard/engagement" icon="spark" title="Engagement scores" sub="How the score is worked out" />
      </section>
      {user.role === "admin" && (
        <section className="card divide-y divide-line">
          <div className="px-3.5 pt-3 text-xs font-bold text-brand">Chapter admin</div>
          <Row href="/admin" icon="shield" title="Admin dashboard" sub="Roster health and records to review" />
          <Row href="/admin/import" icon="upload" title="Bulk member import" sub="Excel or CSV with preview and checks" />
          <Row href="/admin/photos" icon="image" title="Photo mapping" sub="Upload photos and match them to members" />
          <Row href="/admin/users" icon="key" title="Users and logins" sub="Roles, password resets, access" />
          <Row href="/admin/matching" icon="match" title="Smart matching" sub="Score thresholds and recalculation" />
        </section>
      )}
      <section className="card divide-y divide-line">
        <Row href="/change-password" icon="key" title="Change password" sub="Set a new password" />
        <form action={logoutAction}><button className="flex w-full items-center gap-3 p-3.5 text-left">
          <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-brand-soft text-brand"><Icon name="logout" size={20} /></span>
          <span className="text-[15px] font-bold text-brand">Sign out</span></button></form>
      </section>
    </div>
  );
}
