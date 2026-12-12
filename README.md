# Champions Connect

Mobile-first web app (installable PWA) for BNI Chennai North Champions: member directory, profiles, Gives, Asks, Smart Matches, one-to-ones, the lead pipeline and follow-ups now; dashboards, weekly meetings and success stories next.

**Stack:** Next.js 15 (App Router, TypeScript, Tailwind 4) · Postgres via Drizzle ORM (Supabase in production) · hosted on Vercel.

## Phase 1
- Login with mobile number and password; everyone starts with the chapter's starting password and must set their own on first sign-in. Passwords are bcrypt-hashed, sessions are httpOnly cookies, 5 wrong tries lock a login for 15 minutes.
- Roles: `admin`, `leadership` (head table), `member`.
- Member directory with search and category filter, member profiles, edit-my-profile with photo and contact visibility.
- Admin: dashboard of records to review, bulk import from .xlsx/.csv with preview and inline fixes, photo upload and mapping, add member, users and logins (roles, reset password, disable, create login).
- Photos are stored in the database and served only to signed-in users.
- Audit log of logins, profile edits, imports, role changes and resets.

## Phase 2
- Five active Gives and five active Asks per member, checked on the server inside a row lock. Edit, make inactive (frees a slot), reactivate, delete inactive ones nobody has acted on.
- Chapter Give list and Ask list with search (title, keywords, member, company) and filters (industry, business category, target designation).
- Smart matching without any external AI (`src/lib/match-core.ts`): stemmed keywords with business synonyms, weighted keywords 35, text 20, industry 20, category 10, designation 10, company type 5; thin evidence is capped. One row per Give–Ask pair, refreshed in place when either side changes.
- Smart Matches: "Help for me", "I can help" and (head table/admin) "Chapter" views, band filters, match details with reasons, status tracking (new → viewed → interested → connection requested → connected, not relevant, reopen).
- "I can help" on any Ask and "Request introduction" on any Give create connection requests; the other member accepts or declines with a reply. Matches are visible only to the two members and the head table/admin.
- In-app notifications with an unread badge for new matches, interest, requests and replies.
- Admin: Smart matching page with chapter counts, adjustable Excellent/Strong/Potential thresholds and a full recalculation.

## Phase 3
- One-to-ones: request from a match, a profile or the One-to-One tab (quick time picks, in person or online, agenda, expected opportunity). The other member accepts, suggests another time or declines; either can reschedule or cancel with a reason. Only one open request per pair.
- One-to-One tab: waiting for your answer, meetings to wrap up, month calendar, upcoming by day, history, and member stats (scheduled, completed, pending, conversion to opportunity). Head table and admin get a chapter view with meetings by member.
- Reminders without background jobs: when a member opens the app, a meeting within 24 hours sends one reminder, and a past meeting sends one nudge to record the outcome. Calendar file (.ics) download for confirmed meetings.
- Outcomes recorded by each member separately (structured flags, rating, notes, next action, follow-up date). Ticking "Business opportunity identified" goes straight to creating an opportunity, prefilled from the outcome.
- Opportunities are stored as leads from the start (`leads` table: who receives the business, who referred it, source, linked match, Give, Ask and one-to-one, value, probability, dates). Visible to those two members, the creator, the head table and the admin. My opportunities lists business for me and referrals I gave.
- Linked Smart Matches move forward automatically: one-to-one scheduled, completed, opportunity created.

## Phase 4
- Pipeline board: one swipeable column per stage (Lead generated, Contacted, Qualified, Meeting, Negotiation, Won, Lost) with counts and values; views for business for me, referrals I gave, and (head table/admin) the whole chapter; search.
- Lead page: tap a stage or "Move to next" to progress, Mark won / Mark lost capturing closure date, actual value, reason and remarks; tap any stage to reopen. Leads never disappear.
- Activity timeline: notes, calls, meetings, WhatsApp, email, stage changes, follow-ups done and edits, each with who and when.
- Follow-ups per lead (add, mark done); the lead's next action and follow-up date always mirror its earliest open follow-up. Follow-up centre lists overdue, today, the next 7 days and later, including follow-up dates from one-to-one outcomes. A due follow-up sends one in-app reminder.
- Conversion tracking: open pipeline, weighted value, won value (actual value when given), win rate, unique customers, and a lead-to-customer funnel that counts each lead once at the furthest stage it reached.
- Visibility unchanged: the two members and the creator can work a lead, the head table can read every lead, the admin can correct any lead.

## Phase 5

- **My Dashboard** (`/dashboard`): 14 tiles (Gives, Asks, matches, 1-2-1s, leads by stage, pipeline and won value, follow-ups), lead-to-customer funnel, status distribution, monthly leads and won business, match and 1-2-1 conversion. Filters: week, month, quarter, financial year (Apr–Mar), custom range.
- **Chapter Dashboard** (`/dashboard/chapter`, head table and admin only): chapter totals, funnel (each lead counted once at its furthest stage; unique won customers shown separately), charts, member leaderboard and an individual-member filter.
- **Engagement score** (`/dashboard/engagement`): out of 100 from the last 90 days of profile, Gives/Asks, match responses, 1-2-1s, follow-ups, referrals and stories. It never counts rupees.
- **Weekly meetings** (`/meetings`): date, theme, agenda, attendance (present/late/substitute/absent/medical), visitors, the week's Give/Ask updates, announcements and a participation summary.
- **Announcements** (`/announcements`): posted by the head table, optionally pinned, expiring and pushed to every member's notifications; shown on Home.
- **Success stories** (`/stories`): feed of referrals that became business; a won lead offers "Share as success story" with everything prefilled.
- **Monthly recognition** (`/recognition`): Most Helpful, Most One-to-Ones, Most Successful Referrals, Highest Follow-Up Discipline, Most Active Give/Ask Contributor. Ties share an award; nobody wins with zero.

## Admin fixes and dues

- **Password reset and new logins** give the admin a one-time password (copy or send on WhatsApp). It no longer depends on the `INITIAL_PASSWORD` setting, unlocks a locked login and signs the member out; the member sets their own password at the next sign-in. Every admin action on Users and logins now confirms or explains why it could not run. Locked logins show an Unlock button. The same login controls are on each member's admin page.
- Re-importing a roster no longer blanks fields (head table role, email, review notes) that the file leaves empty. Importing without a starting password saves the members and leaves their logins to Users and logins.
- Setting or clearing a member's head table role updates their login role (the admin role is never changed). Marking a member inactive signs them out; saving a profile no longer re-enables a login the admin disabled.
- Spreadsheets up to 4 MB can be imported (server actions were capped at 1 MB).
- **Dues** (`/dues`): the treasurer (head table member whose role is Treasurer) and the admin raise the quarterly meeting fee (default ₹7,000) for all active members, add membership renewals, record full or part payments (UPI, bank, cash, cheque, reference), undo or waive, and send WhatsApp reminders. Pending (overdue first), by member, and paid views, plus totals and this quarter's collection. President and Vice President can view. Every member sees their own dues on My Business (`/dues/mine`) and on Home when something is pending, and gets an in-app notification when a due is raised.

## Run locally
```bash
cp .env.example .env.local      # fill in DATABASE_URL, INITIAL_PASSWORD, ADMIN_MOBILE
npm install
npm run db:migrate              # creates tables from ./drizzle
npm run seed:roster -- /path/to/members.csv /path/to/photos   # optional: load the roster
npm run dev
```
Member data (the roster CSV and photos) is kept out of this repo on purpose.

## Deploy (Supabase + Vercel)
1. Supabase: create a project in the Mumbai region. Copy the **Session pooler** connection string (Connect → Session pooler) and put your database password into it.
2. Vercel: Add New → Project → import this repo. Before deploying, add Environment Variables `DATABASE_URL`, `INITIAL_PASSWORD` and `ADMIN_MOBILE`, then Deploy.
   Every build runs `scripts/migrate.ts`: it applies migrations and, on an empty database, creates the first admin login.
3. Sign in as the admin, set a password, then use Admin → Bulk import (members file) and Admin → Photo mapping (photos named CNC-###.jpg).
4. On a phone, open the site and use "Add to Home Screen".
