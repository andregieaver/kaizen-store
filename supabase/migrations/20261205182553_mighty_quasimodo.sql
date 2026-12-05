CREATE TABLE "commerce"."drill_stores" (
	"store_id" uuid PRIMARY KEY NOT NULL,
	"account_id" uuid,
	"slug" text NOT NULL,
	"purge_after" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"purged_at" timestamp with time zone,
	"files_removed_at" timestamp with time zone,
	CONSTRAINT "drill_stores_files_after_purge" CHECK ("commerce"."drill_stores"."files_removed_at" is null or "commerce"."drill_stores"."purged_at" is not null)
);
--> statement-breakpoint
ALTER TABLE "commerce"."drill_stores" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "drill_stores_due_idx" ON "commerce"."drill_stores" USING btree ("purge_after") WHERE "commerce"."drill_stores"."purged_at" is null;--> statement-breakpoint
CREATE INDEX "drill_stores_files_idx" ON "commerce"."drill_stores" USING btree ("purged_at") WHERE "commerce"."drill_stores"."purged_at" is not null and "commerce"."drill_stores"."files_removed_at" is null;