-- The TV board (D1014): a TV paired to a store by a code (`tv_screens`, written only by src/server/tv-screens.ts), and the kind of page a
-- visitor saw last (`visits.last_kind`), so the board can count who is at each step of buying right now. `visits` is a hot table (D569):
-- the column has no default, so adding it changes no row, and its check is added not valid and validated in the next file.
CREATE TABLE "commerce"."tv_screens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid,
	"secret_hash" text NOT NULL,
	"code_hash" text,
	"code_expires_at" timestamp with time zone,
	"name" text DEFAULT '' NOT NULL,
	"theme" text DEFAULT 'ink' NOT NULL,
	"lang" text DEFAULT 'en' NOT NULL,
	"connected_by" uuid,
	"connected_at" timestamp with time zone,
	"last_seen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tv_screens_secret" CHECK ("commerce"."tv_screens"."secret_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "tv_screens_code" CHECK ("commerce"."tv_screens"."code_hash" is null or ("commerce"."tv_screens"."code_hash" ~ '^[0-9a-f]{64}$' and "commerce"."tv_screens"."store_id" is null and "commerce"."tv_screens"."code_expires_at" is not null)),
	CONSTRAINT "tv_screens_connected" CHECK (("commerce"."tv_screens"."store_id" is null) = ("commerce"."tv_screens"."connected_at" is null)),
	CONSTRAINT "tv_screens_theme" CHECK ("commerce"."tv_screens"."theme" in ('ink', 'mission', 'stadium', 'daylight', 'friday')),
	CONSTRAINT "tv_screens_lang" CHECK ("commerce"."tv_screens"."lang" in ('en', 'nb')),
	CONSTRAINT "tv_screens_name" CHECK (char_length("commerce"."tv_screens"."name") <= 60)
);
--> statement-breakpoint
ALTER TABLE "commerce"."tv_screens" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "commerce"."visits" ADD COLUMN "last_kind" text;--> statement-breakpoint
ALTER TABLE "commerce"."tv_screens" ADD CONSTRAINT "tv_screens_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."tv_screens" ADD CONSTRAINT "tv_screens_connected_by_accounts_id_fk" FOREIGN KEY ("connected_by") REFERENCES "commerce"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "tv_screens_secret_idx" ON "commerce"."tv_screens" USING btree ("secret_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "tv_screens_code_idx" ON "commerce"."tv_screens" USING btree ("code_hash");--> statement-breakpoint
CREATE INDEX "tv_screens_store_idx" ON "commerce"."tv_screens" USING btree ("store_id");--> statement-breakpoint
CREATE INDEX "tv_screens_connected_by_idx" ON "commerce"."tv_screens" USING btree ("connected_by");--> statement-breakpoint
CREATE INDEX "tv_screens_created_idx" ON "commerce"."tv_screens" USING btree ("created_at");--> statement-breakpoint
ALTER TABLE "commerce"."visits" ADD CONSTRAINT "visits_last_kind" CHECK ("commerce"."visits"."last_kind" is null or "commerce"."visits"."last_kind" in ('product', 'cart', 'checkout', 'order', 'other')) NOT VALID;