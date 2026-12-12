import {
  pgTable, serial, text, integer, boolean, timestamp, jsonb, pgEnum, customType, index, uniqueIndex, date, bigint,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

export const roleEnum = pgEnum("role", ["admin", "leadership", "member"]);
export const memberStatusEnum = pgEnum("member_status", ["active", "inactive"]);

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  mobile: text("mobile").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: roleEnum("role").notNull().default("member"),
  mustChangePassword: boolean("must_change_password").notNull().default(true),
  active: boolean("active").notNull().default(true),
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(), // sha256 of the cookie token
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("sessions_user_idx").on(t.userId)]);

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  industry: text("industry"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const companies = pgTable("companies", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const members = pgTable("members", {
  id: serial("id").primaryKey(),
  memberCode: text("member_code").notNull().unique(),
  userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
  fullName: text("full_name").notNull(),
  chapterRole: text("chapter_role"), // e.g. President, Vice President, Treasurer
  categoryId: integer("category_id").references(() => categories.id),
  companyId: integer("company_id").references(() => companies.id),
  designation: text("designation"),
  description: text("description"),
  productsServices: text("products_services"),
  mobile: text("mobile"),
  email: text("email"),
  website: text("website"),
  location: text("location"),
  yearsInBusiness: integer("years_in_business"),
  preferredReferrals: text("preferred_referrals"),
  showMobile: boolean("show_mobile").notNull().default(true),
  showEmail: boolean("show_email").notNull().default(true),
  status: memberStatusEnum("status").notNull().default("active"),
  isDemo: boolean("is_demo").notNull().default(false),
  reviewFlags: text("review_flags"),
  photo: bytea("photo"),
  photoMime: text("photo_mime"),
  photoUpdatedAt: timestamp("photo_updated_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("members_user_idx").on(t.userId),
  index("members_mobile_idx").on(t.mobile),
  index("members_category_idx").on(t.categoryId),
]);

export const auditLogs = pgTable("audit_logs", {
  id: serial("id").primaryKey(),
  actorUserId: integer("actor_user_id").references(() => users.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  entityId: text("entity_id"),
  details: jsonb("details"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("audit_entity_idx").on(t.entity, t.entityId)]);

/* ---------- Phase 2: Gives, Asks, Smart Matches, connection requests ---------- */

export const priorityEnum = pgEnum("ask_priority", ["high", "medium", "low"]);
export const matchStatusEnum = pgEnum("match_status", [
  "new", "viewed", "interested", "connection_requested", "accepted",
  "one_to_one_scheduled", "one_to_one_completed", "opportunity_created", "not_relevant", "closed",
]);
export const requestStatusEnum = pgEnum("request_status", ["pending", "accepted", "declined", "withdrawn"]);

export const gives = pgTable("gives", {
  id: serial("id").primaryKey(),
  memberId: integer("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description"),
  industry: text("industry"),
  category: text("category"),
  targetDesignation: text("target_designation"),
  targetCompanyType: text("target_company_type"),
  geography: text("geography"),
  keywords: text("keywords"),
  assistanceType: text("assistance_type"),
  availability: text("availability"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("gives_member_idx").on(t.memberId, t.active)]);

export const asks = pgTable("asks", {
  id: serial("id").primaryKey(),
  memberId: integer("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description"),
  industry: text("industry"),
  category: text("category"),
  targetCompany: text("target_company"),
  targetDesignation: text("target_designation"),
  geography: text("geography"),
  keywords: text("keywords"),
  expectedIntro: text("expected_intro"),
  priority: priorityEnum("priority").notNull().default("medium"),
  requiredBy: date("required_by"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("asks_member_idx").on(t.memberId, t.active)]);

/** One row per Give–Ask pair, ever. Refreshed in place when either side changes. */
export const matches = pgTable("matches", {
  id: serial("id").primaryKey(),
  giveId: integer("give_id").notNull().references(() => gives.id, { onDelete: "cascade" }),
  askId: integer("ask_id").notNull().references(() => asks.id, { onDelete: "cascade" }),
  giverMemberId: integer("giver_member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  askerMemberId: integer("asker_member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  score: integer("score").notNull(),
  reasons: jsonb("reasons").$type<string[]>().notNull().default([]),
  current: boolean("current").notNull().default(true), // false when score fell below the minimum or a side went inactive
  status: matchStatusEnum("status").notNull().default("new"),
  giverSeenAt: timestamp("giver_seen_at", { withTimezone: true }),
  askerSeenAt: timestamp("asker_seen_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("matches_pair_idx").on(t.giveId, t.askId),
  index("matches_giver_idx").on(t.giverMemberId, t.current),
  index("matches_asker_idx").on(t.askerMemberId, t.current),
]);

export const connectionRequests = pgTable("connection_requests", {
  id: serial("id").primaryKey(),
  fromMemberId: integer("from_member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  toMemberId: integer("to_member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(), // "can_help" (on an Ask) or "intro_request" (on a Give)
  askId: integer("ask_id").references(() => asks.id, { onDelete: "set null" }),
  giveId: integer("give_id").references(() => gives.id, { onDelete: "set null" }),
  matchId: integer("match_id").references(() => matches.id, { onDelete: "set null" }),
  message: text("message"),
  reply: text("reply"),
  status: requestStatusEnum("status").notNull().default("pending"),
  respondedAt: timestamp("responded_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("requests_to_idx").on(t.toMemberId, t.status),
  index("requests_from_idx").on(t.fromMemberId, t.status),
]);

export const notifications = pgTable("notifications", {
  id: serial("id").primaryKey(),
  memberId: integer("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  body: text("body"),
  link: text("link"),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("notifications_member_idx").on(t.memberId, t.readAt)]);

export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ---------- Phase 3: one-to-ones, meeting outcomes, opportunities ---------- */

export const meetingStatusEnum = pgEnum("meeting_status", ["requested", "proposed", "confirmed", "completed", "cancelled", "declined"]);
export const meetingModeEnum = pgEnum("meeting_mode", ["physical", "online"]);
export const leadSourceEnum = pgEnum("lead_source", ["match", "one_to_one", "member_referral", "external_referral", "other"]);
export const leadStageEnum = pgEnum("lead_stage", ["generated", "contacted", "qualified", "meeting", "proposal", "won", "lost"]);

export const oneToOnes = pgTable("one_to_ones", {
  id: serial("id").primaryKey(),
  requesterId: integer("requester_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  inviteeId: integer("invitee_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  durationMin: integer("duration_min").notNull().default(45),
  mode: meetingModeEnum("mode").notNull().default("physical"),
  location: text("location"),
  meetingLink: text("meeting_link"),
  agenda: text("agenda"),
  expectedOpportunity: text("expected_opportunity"),
  notes: text("notes"), // shared discussion notes
  status: meetingStatusEnum("status").notNull().default("requested"),
  proposedById: integer("proposed_by_id").references(() => members.id, { onDelete: "set null" }), // who must NOT answer the current proposal
  proposalNote: text("proposal_note"),
  matchId: integer("match_id").references(() => matches.id, { onDelete: "set null" }),
  cancelledById: integer("cancelled_by_id").references(() => members.id, { onDelete: "set null" }),
  cancelReason: text("cancel_reason"),
  reminderSentAt: timestamp("reminder_sent_at", { withTimezone: true }),
  outcomeNudgedAt: timestamp("outcome_nudged_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("o2o_requester_idx").on(t.requesterId, t.startsAt),
  index("o2o_invitee_idx").on(t.inviteeId, t.startsAt),
  index("o2o_status_idx").on(t.status, t.startsAt),
]);

export const meetingOutcomes = pgTable("meeting_outcomes", {
  id: serial("id").primaryKey(),
  oneToOneId: integer("one_to_one_id").notNull().references(() => oneToOnes.id, { onDelete: "cascade" }),
  memberId: integer("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  understanding: boolean("understanding").notNull().default(false),
  referralIdentified: boolean("referral_identified").notNull().default(false),
  introPromised: boolean("intro_promised").notNull().default(false),
  introCompleted: boolean("intro_completed").notNull().default(false),
  opportunityIdentified: boolean("opportunity_identified").notNull().default(false),
  followUpRequired: boolean("follow_up_required").notNull().default(false),
  noOpportunity: boolean("no_opportunity").notNull().default(false),
  rating: integer("rating"),
  notes: text("notes"),
  nextAction: text("next_action"),
  nextFollowUp: date("next_follow_up"),
  followUpDoneAt: timestamp("follow_up_done_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("outcome_meeting_member_idx").on(t.oneToOneId, t.memberId)]);

/** Opportunities are leads from the start; phase 4 adds the pipeline, activities and follow-ups. */
export const leads = pgTable("leads", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  customerName: text("customer_name").notNull(),
  contactPerson: text("contact_person"),
  mobile: text("mobile"),
  email: text("email"),
  industry: text("industry"),
  category: text("category"),
  ownerMemberId: integer("owner_member_id").notNull().references(() => members.id), // receives the business
  referringMemberId: integer("referring_member_id").references(() => members.id), // passed the referral
  createdByMemberId: integer("created_by_member_id").references(() => members.id),
  source: leadSourceEnum("source").notNull(),
  giveId: integer("give_id").references(() => gives.id, { onDelete: "set null" }),
  askId: integer("ask_id").references(() => asks.id, { onDelete: "set null" }),
  matchId: integer("match_id").references(() => matches.id, { onDelete: "set null" }),
  oneToOneId: integer("one_to_one_id").references(() => oneToOnes.id, { onDelete: "set null" }),
  estimatedValue: bigint("estimated_value", { mode: "number" }),
  probability: integer("probability"),
  expectedClosure: date("expected_closure"),
  description: text("description"),
  nextAction: text("next_action"),
  followUpDate: date("follow_up_date"),
  remarks: text("remarks"),
  stage: leadStageEnum("stage").notNull().default("generated"),
  furthestStage: integer("furthest_stage").notNull().default(0), // 0 generated … 4 proposal, 5 won; used for honest funnels
  closedAt: date("closed_at"),
  actualValue: bigint("actual_value", { mode: "number" }),
  closeReason: text("close_reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("leads_owner_idx").on(t.ownerMemberId, t.stage),
  index("leads_referrer_idx").on(t.referringMemberId, t.stage),
  index("leads_o2o_idx").on(t.oneToOneId),
]);

/* ---------- Phase 4: lead activities and follow-ups ---------- */

export const activityKindEnum = pgEnum("activity_kind", ["created", "note", "call", "meeting", "email", "whatsapp", "stage", "follow_up_done", "edited"]);

export const leadActivities = pgTable("lead_activities", {
  id: serial("id").primaryKey(),
  leadId: integer("lead_id").notNull().references(() => leads.id, { onDelete: "cascade" }),
  memberId: integer("member_id").references(() => members.id, { onDelete: "set null" }),
  kind: activityKindEnum("kind").notNull(),
  body: text("body"),
  fromStage: leadStageEnum("from_stage"),
  toStage: leadStageEnum("to_stage"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("activities_lead_idx").on(t.leadId, t.createdAt)]);

export const followUps = pgTable("follow_ups", {
  id: serial("id").primaryKey(),
  leadId: integer("lead_id").notNull().references(() => leads.id, { onDelete: "cascade" }),
  memberId: integer("member_id").notNull().references(() => members.id, { onDelete: "cascade" }), // who does it
  dueDate: date("due_date").notNull(),
  action: text("action").notNull(),
  doneAt: timestamp("done_at", { withTimezone: true }),
  doneNote: text("done_note"),
  notifiedAt: timestamp("notified_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("follow_ups_member_idx").on(t.memberId, t.doneAt, t.dueDate), index("follow_ups_lead_idx").on(t.leadId)]);

/* ---------- Phase 5: weekly meetings, announcements, success stories ---------- */

export const attendanceEnum = pgEnum("attendance_status", ["present", "late", "substitute", "absent", "medical"]);

export const weeklyMeetings = pgTable("weekly_meetings", {
  id: serial("id").primaryKey(),
  meetingDate: date("meeting_date").notNull().unique(),
  theme: text("theme"),
  agenda: text("agenda"),
  notes: text("notes"),
  createdByUserId: integer("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const attendance = pgTable("attendance", {
  id: serial("id").primaryKey(),
  meetingId: integer("meeting_id").notNull().references(() => weeklyMeetings.id, { onDelete: "cascade" }),
  memberId: integer("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  status: attendanceEnum("status").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("attendance_meeting_member_idx").on(t.meetingId, t.memberId)]);

export const visitors = pgTable("visitors", {
  id: serial("id").primaryKey(),
  meetingId: integer("meeting_id").notNull().references(() => weeklyMeetings.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  business: text("business"),
  mobile: text("mobile"),
  invitedByMemberId: integer("invited_by_member_id").references(() => members.id, { onDelete: "set null" }),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const announcements = pgTable("announcements", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  body: text("body"),
  pinned: boolean("pinned").notNull().default(false),
  expiresOn: date("expires_on"),
  createdByUserId: integer("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const successStories = pgTable("success_stories", {
  id: serial("id").primaryKey(),
  referringMemberId: integer("referring_member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  receivingMemberId: integer("receiving_member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  customer: text("customer").notNull(),
  businessValue: bigint("business_value", { mode: "number" }),
  storyDate: date("story_date").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  leadId: integer("lead_id").references(() => leads.id, { onDelete: "set null" }),
  createdByMemberId: integer("created_by_member_id").references(() => members.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("stories_date_idx").on(t.storyDate), uniqueIndex("stories_lead_idx").on(t.leadId)]);

/* ---------- Dues: membership renewals and the quarterly meeting fee ---------- */

export const dueKindEnum = pgEnum("due_kind", ["meeting_fee", "renewal"]);

/** One charge a member owes the chapter. Paid when paid_amount reaches amount. Amounts are whole rupees. */
export const dues = pgTable("dues", {
  id: serial("id").primaryKey(),
  memberId: integer("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  kind: dueKindEnum("kind").notNull(),
  period: text("period").notNull(), // meeting fee: quarter start "2026-10"; renewal: due date "2027-03-31"
  label: text("label").notNull(), // "Oct–Dec 2026" or "Membership renewal"
  amount: integer("amount").notNull(),
  dueDate: date("due_date").notNull(),
  paidAmount: integer("paid_amount").notNull().default(0),
  paidOn: date("paid_on"),
  paymentMode: text("payment_mode"),
  reference: text("reference"),
  notes: text("notes"),
  createdByUserId: integer("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("dues_member_kind_period_idx").on(t.memberId, t.kind, t.period),
  index("dues_due_idx").on(t.dueDate),
]);
