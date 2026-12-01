ALTER TABLE "commerce"."pim_links" ADD COLUMN "content_hash" text;--> statement-breakpoint
ALTER TABLE "commerce"."pim_links" ADD COLUMN "gone_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "commerce"."pim_links" ADD CONSTRAINT "pim_links_hash" CHECK ("commerce"."pim_links"."content_hash" is null or "commerce"."pim_links"."content_hash" ~ '^[0-9a-f]{64}$');