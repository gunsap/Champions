# Champions Connect

Mobile-first web app (installable PWA) for BNI Chennai North Champions: member directory, profiles, Gives, Asks and Smart Matches now; one-to-ones, leads and dashboards in later phases.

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
