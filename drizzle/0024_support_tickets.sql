CREATE TABLE "support_tickets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" integer GENERATED ALWAYS AS IDENTITY (sequence name "support_tickets_number_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1001 CACHE 1),
	"student_id" uuid NOT NULL,
	"subject" text NOT NULL,
	"status" text NOT NULL,
	"title" text NOT NULL,
	"page" text NOT NULL,
	"test_id" uuid,
	"test_version_id" uuid,
	"test_title" text,
	"question" integer,
	"browser" text NOT NULL,
	"width" integer NOT NULL,
	"screenshot_file_id" uuid,
	"opened_at" timestamp with time zone NOT NULL,
	"resolved_by_id" uuid,
	"resolved_by_role" text,
	"resolved_at" timestamp with time zone,
	"resolved_note" text,
	CONSTRAINT "support_tickets_number_unique" UNIQUE("number")
);
--> statement-breakpoint
CREATE TABLE "ticket_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ticket_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"event" text,
	"by_id" uuid NOT NULL,
	"by_role" text NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"read_by_student_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "ticket_messages" ADD CONSTRAINT "ticket_messages_ticket_id_support_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."support_tickets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "support_tickets_student_idx" ON "support_tickets" USING btree ("student_id","opened_at");--> statement-breakpoint
CREATE INDEX "support_tickets_status_idx" ON "support_tickets" USING btree ("status","opened_at");--> statement-breakpoint
CREATE INDEX "ticket_messages_ticket_idx" ON "ticket_messages" USING btree ("ticket_id","created_at");