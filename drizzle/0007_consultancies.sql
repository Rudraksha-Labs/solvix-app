CREATE TYPE "public"."consultancy_link_state" AS ENUM('waiting', 'approved', 'rejected');--> statement-breakpoint
CREATE TABLE "consultancies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"contact_person" text NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"partner_code" text NOT NULL,
	"code_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "consultancies_partner_code_key" UNIQUE("partner_code"),
	CONSTRAINT "consultancies_partner_code_shape" CHECK ("consultancies"."partner_code" ~ '^[A-Z0-9]{6,12}$')
);
--> statement-breakpoint
CREATE TABLE "consultancy_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" uuid NOT NULL,
	"consultancy_id" uuid NOT NULL,
	"code_entered" text NOT NULL,
	"state" "consultancy_link_state" DEFAULT 'waiting' NOT NULL,
	"asked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"reason" text
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "partner_code_asked_at" timestamp with time zone;--> statement-breakpoint
-- Accounts made before the pop-up existed are not new: they are never asked (decision 120).
UPDATE "users" SET "partner_code_asked_at" = "created_at";--> statement-breakpoint
ALTER TABLE "consultancy_links" ADD CONSTRAINT "consultancy_links_consultancy_id_consultancies_id_fk" FOREIGN KEY ("consultancy_id") REFERENCES "public"."consultancies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "consultancy_links_one_open_idx" ON "consultancy_links" USING btree ("student_id") WHERE "consultancy_links"."state" in ('waiting', 'approved');--> statement-breakpoint
CREATE INDEX "consultancy_links_consultancy_idx" ON "consultancy_links" USING btree ("consultancy_id","asked_at");--> statement-breakpoint
CREATE INDEX "consultancy_links_state_idx" ON "consultancy_links" USING btree ("state","asked_at");