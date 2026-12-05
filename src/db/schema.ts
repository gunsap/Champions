import {
  pgTable, serial, text, integer, boolean, timestamp, jsonb, pgEnum, customType, index, uniqueIndex,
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
