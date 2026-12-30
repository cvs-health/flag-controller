ALTER TABLE "applications" ADD COLUMN "external_id" text;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_external_id_unique" UNIQUE("external_id");