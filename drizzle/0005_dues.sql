CREATE TYPE "public"."due_kind" AS ENUM('meeting_fee', 'renewal');--> statement-breakpoint
CREATE TABLE "dues" (
	"id" serial PRIMARY KEY NOT NULL,
	"member_id" integer NOT NULL,
	"kind" "due_kind" NOT NULL,
	"period" text NOT NULL,
	"label" text NOT NULL,
	"amount" integer NOT NULL,
	"due_date" date NOT NULL,
	"paid_amount" integer DEFAULT 0 NOT NULL,
	"paid_on" date,
	"payment_mode" text,
	"reference" text,
	"notes" text,
	"created_by_user_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "dues" ADD CONSTRAINT "dues_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dues" ADD CONSTRAINT "dues_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "dues_member_kind_period_idx" ON "dues" USING btree ("member_id","kind","period");--> statement-breakpoint
CREATE INDEX "dues_due_idx" ON "dues" USING btree ("due_date");