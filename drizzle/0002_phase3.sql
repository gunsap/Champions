CREATE TYPE "public"."lead_source" AS ENUM('match', 'one_to_one', 'member_referral', 'external_referral', 'other');--> statement-breakpoint
CREATE TYPE "public"."lead_stage" AS ENUM('generated', 'contacted', 'qualified', 'meeting', 'proposal', 'won', 'lost');--> statement-breakpoint
CREATE TYPE "public"."meeting_mode" AS ENUM('physical', 'online');--> statement-breakpoint
CREATE TYPE "public"."meeting_status" AS ENUM('requested', 'proposed', 'confirmed', 'completed', 'cancelled', 'declined');--> statement-breakpoint
CREATE TABLE "leads" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"customer_name" text NOT NULL,
	"contact_person" text,
	"mobile" text,
	"email" text,
	"industry" text,
	"category" text,
	"owner_member_id" integer NOT NULL,
	"referring_member_id" integer,
	"created_by_member_id" integer,
	"source" "lead_source" NOT NULL,
	"give_id" integer,
	"ask_id" integer,
	"match_id" integer,
	"one_to_one_id" integer,
	"estimated_value" bigint,
	"probability" integer,
	"expected_closure" date,
	"description" text,
	"next_action" text,
	"follow_up_date" date,
	"remarks" text,
	"stage" "lead_stage" DEFAULT 'generated' NOT NULL,
	"closed_at" date,
	"actual_value" bigint,
	"close_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "meeting_outcomes" (
	"id" serial PRIMARY KEY NOT NULL,
	"one_to_one_id" integer NOT NULL,
	"member_id" integer NOT NULL,
	"understanding" boolean DEFAULT false NOT NULL,
	"referral_identified" boolean DEFAULT false NOT NULL,
	"intro_promised" boolean DEFAULT false NOT NULL,
	"intro_completed" boolean DEFAULT false NOT NULL,
	"opportunity_identified" boolean DEFAULT false NOT NULL,
	"follow_up_required" boolean DEFAULT false NOT NULL,
	"no_opportunity" boolean DEFAULT false NOT NULL,
	"rating" integer,
	"notes" text,
	"next_action" text,
	"next_follow_up" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "one_to_ones" (
	"id" serial PRIMARY KEY NOT NULL,
	"requester_id" integer NOT NULL,
	"invitee_id" integer NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"duration_min" integer DEFAULT 45 NOT NULL,
	"mode" "meeting_mode" DEFAULT 'physical' NOT NULL,
	"location" text,
	"meeting_link" text,
	"agenda" text,
	"expected_opportunity" text,
	"notes" text,
	"status" "meeting_status" DEFAULT 'requested' NOT NULL,
	"proposed_by_id" integer,
	"proposal_note" text,
	"match_id" integer,
	"cancelled_by_id" integer,
	"cancel_reason" text,
	"reminder_sent_at" timestamp with time zone,
	"outcome_nudged_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_owner_member_id_members_id_fk" FOREIGN KEY ("owner_member_id") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_referring_member_id_members_id_fk" FOREIGN KEY ("referring_member_id") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_created_by_member_id_members_id_fk" FOREIGN KEY ("created_by_member_id") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_give_id_gives_id_fk" FOREIGN KEY ("give_id") REFERENCES "public"."gives"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_ask_id_asks_id_fk" FOREIGN KEY ("ask_id") REFERENCES "public"."asks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_one_to_one_id_one_to_ones_id_fk" FOREIGN KEY ("one_to_one_id") REFERENCES "public"."one_to_ones"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_outcomes" ADD CONSTRAINT "meeting_outcomes_one_to_one_id_one_to_ones_id_fk" FOREIGN KEY ("one_to_one_id") REFERENCES "public"."one_to_ones"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_outcomes" ADD CONSTRAINT "meeting_outcomes_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "one_to_ones" ADD CONSTRAINT "one_to_ones_requester_id_members_id_fk" FOREIGN KEY ("requester_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "one_to_ones" ADD CONSTRAINT "one_to_ones_invitee_id_members_id_fk" FOREIGN KEY ("invitee_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "one_to_ones" ADD CONSTRAINT "one_to_ones_proposed_by_id_members_id_fk" FOREIGN KEY ("proposed_by_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "one_to_ones" ADD CONSTRAINT "one_to_ones_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "one_to_ones" ADD CONSTRAINT "one_to_ones_cancelled_by_id_members_id_fk" FOREIGN KEY ("cancelled_by_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "leads_owner_idx" ON "leads" USING btree ("owner_member_id","stage");--> statement-breakpoint
CREATE INDEX "leads_referrer_idx" ON "leads" USING btree ("referring_member_id","stage");--> statement-breakpoint
CREATE INDEX "leads_o2o_idx" ON "leads" USING btree ("one_to_one_id");--> statement-breakpoint
CREATE UNIQUE INDEX "outcome_meeting_member_idx" ON "meeting_outcomes" USING btree ("one_to_one_id","member_id");--> statement-breakpoint
CREATE INDEX "o2o_requester_idx" ON "one_to_ones" USING btree ("requester_id","starts_at");--> statement-breakpoint
CREATE INDEX "o2o_invitee_idx" ON "one_to_ones" USING btree ("invitee_id","starts_at");--> statement-breakpoint
CREATE INDEX "o2o_status_idx" ON "one_to_ones" USING btree ("status","starts_at");