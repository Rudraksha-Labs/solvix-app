CREATE TABLE "test_openings" (
	"student_id" uuid NOT NULL,
	"test_id" uuid NOT NULL,
	"opened_at" timestamp with time zone NOT NULL,
	CONSTRAINT "test_openings_pk" PRIMARY KEY("student_id","test_id")
);
--> statement-breakpoint
ALTER TABLE "test_openings" ADD CONSTRAINT "test_openings_test_id_tests_id_fk" FOREIGN KEY ("test_id") REFERENCES "public"."tests"("id") ON DELETE cascade ON UPDATE no action;