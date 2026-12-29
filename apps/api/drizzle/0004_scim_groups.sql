ALTER TABLE "team_members" ADD COLUMN "provisioned" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "teams" ADD COLUMN "external_id" text;--> statement-breakpoint
ALTER TABLE "teams" ADD COLUMN "scim_group_id" text;--> statement-breakpoint
-- The old check-then-insert could race into duplicate memberships.
DELETE FROM "team_members" AS "a" USING "team_members" AS "b" WHERE "a"."team_id" = "b"."team_id" AND "a"."user_id" = "b"."user_id" AND "a"."id" > "b"."id";--> statement-breakpoint
CREATE UNIQUE INDEX "teamMembers_teamId_userId_uidx" ON "team_members" USING btree ("team_id","user_id");--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_external_id_unique" UNIQUE("external_id");--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_scim_group_id_unique" UNIQUE("scim_group_id");