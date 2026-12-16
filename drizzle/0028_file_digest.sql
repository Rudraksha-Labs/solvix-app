ALTER TABLE "files" ADD COLUMN "digest" text;--> statement-breakpoint
CREATE INDEX "files_digest_idx" ON "files" USING btree ("digest");