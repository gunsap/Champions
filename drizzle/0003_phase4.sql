CREATE TYPE "public"."activity_kind" AS ENUM('created', 'note', 'call', 'meeting', 'email', 'whatsapp', 'stage', 'follow_up_done', 'edited');--> statement-breakpoint
CREATE TABLE "follow_ups" (
	"id" serial PRIMARY KEY NOT NULL,
	"lead_id" integer NOT NULL,
	"member_id" integer NOT NULL,
	"due_date" date NOT NULL,
	"action" text NOT NULL,
	"done_at" timestamp with time zone,
	"done_note" text,
	"notified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lead_activities" (
	"id" serial PRIMARY KEY NOT NULL,
	"lead_id" integer NOT NULL,
	"member_id" integer,
	"kind" "activity_kind" NOT NULL,
	"body" text,
	"from_stage" "lead_stage",
	"to_stage" "lead_stage",
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "furthest_stage" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "meeting_outcomes" ADD COLUMN "follow_up_done_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "follow_ups" ADD CONSTRAINT "follow_ups_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "follow_ups" ADD CONSTRAINT "follow_ups_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_activities" ADD CONSTRAINT "lead_activities_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_activities" ADD CONSTRAINT "lead_activities_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "follow_ups_member_idx" ON "follow_ups" USING btree ("member_id","done_at","due_date");--> statement-breakpoint
CREATE INDEX "follow_ups_lead_idx" ON "follow_ups" USING btree ("lead_id");--> statement-breakpoint
CREATE INDEX "activities_lead_idx" ON "lead_activities" USING btree ("lead_id","created_at");--> statement-breakpoint
INSERT INTO "lead_activities" ("lead_id", "member_id", "kind", "body", "created_at")
  SELECT "id", "created_by_member_id", 'created', NULL, "created_at" FROM "leads";--> statement-breakpoint
INSERT INTO "follow_ups" ("lead_id", "member_id", "due_date", "action")
  SELECT "id", "owner_member_id", "follow_up_date", coalesce("next_action", 'Follow up') FROM "leads"
  WHERE "follow_up_date" IS NOT NULL AND "stage" NOT IN ('won', 'lost');
