ALTER TABLE "logs" DROP CONSTRAINT "log_subject_type_check";--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "deactivated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "logs" ADD CONSTRAINT "log_subject_type_check" CHECK ("logs"."subject_type" IN ('application', 'context', 'feature-flag', 'rule', 'segment', 'team', 'user', 'variation', 'feature-flag-environment'));