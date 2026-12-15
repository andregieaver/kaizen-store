-- The platform's TV board (D1017): a TV can show Kaizena Flow's own board (`platform`), connected from the platform admin, never with a
-- store. The two checks that read "connected" as "has a store" are made again to read a store's or the platform's, in this one transaction;
-- the code still running writes no platform TV, so it meets both the old and the new checks. `tv_screens` is small and not a hot table.
ALTER TABLE "commerce"."tv_screens" DROP CONSTRAINT "tv_screens_code";--> statement-breakpoint
ALTER TABLE "commerce"."tv_screens" DROP CONSTRAINT "tv_screens_connected";--> statement-breakpoint
ALTER TABLE "commerce"."tv_screens" ADD COLUMN "platform" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "commerce"."tv_screens" ADD CONSTRAINT "tv_screens_one_board" CHECK (not ("commerce"."tv_screens"."platform" and "commerce"."tv_screens"."store_id" is not null));--> statement-breakpoint
ALTER TABLE "commerce"."tv_screens" ADD CONSTRAINT "tv_screens_code" CHECK ("commerce"."tv_screens"."code_hash" is null or ("commerce"."tv_screens"."code_hash" ~ '^[0-9a-f]{64}$' and "commerce"."tv_screens"."store_id" is null and not "commerce"."tv_screens"."platform" and "commerce"."tv_screens"."code_expires_at" is not null));--> statement-breakpoint
ALTER TABLE "commerce"."tv_screens" ADD CONSTRAINT "tv_screens_connected" CHECK (("commerce"."tv_screens"."store_id" is null and not "commerce"."tv_screens"."platform") = ("commerce"."tv_screens"."connected_at" is null));