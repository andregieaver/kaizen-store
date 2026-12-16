-- A link to the TV board (D1020): a row made connected whose secret is the link's token, kept as it is so the admin can copy the link again,
-- and as its SHA-256 in secret_hash like a TV's. A new nullable column, its unique index and its check; the code still running writes no
-- link. `tv_screens` is small and not a hot table.
ALTER TABLE "commerce"."tv_screens" ADD COLUMN "link_token" text;--> statement-breakpoint
CREATE UNIQUE INDEX "tv_screens_link_idx" ON "commerce"."tv_screens" USING btree ("link_token");--> statement-breakpoint
ALTER TABLE "commerce"."tv_screens" ADD CONSTRAINT "tv_screens_link" CHECK ("commerce"."tv_screens"."link_token" is null or ("commerce"."tv_screens"."link_token" ~ '^tvl_[A-Za-z0-9_-]{43}$' and "commerce"."tv_screens"."connected_at" is not null and "commerce"."tv_screens"."secret_hash" = encode(sha256(convert_to("commerce"."tv_screens"."link_token", 'UTF8')), 'hex')));