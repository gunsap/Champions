import {
  pgTable, serial, text, integer, boolean, timestamp, jsonb, pgEnum, customType, index, uniqueIndex, date,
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
