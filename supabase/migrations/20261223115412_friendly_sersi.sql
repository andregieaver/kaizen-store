CREATE TABLE "commerce"."showroom_lights" (
	"key" text PRIMARY KEY NOT NULL,
	"store_id" uuid,
	"page_id" uuid,
	"status" text DEFAULT 'wanted' NOT NULL,
	"job" jsonb,
	"tries" integer DEFAULT 0 NOT NULL,
	"seconds" integer,
	"problem" text,
	"asked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"done_at" timestamp with time zone,
	"used_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "showroom_lights_key" CHECK ("commerce"."showroom_lights"."key" ~ '^[0-9a-f]{32}$'),
	CONSTRAINT "showroom_lights_status" CHECK ("commerce"."showroom_lights"."status" in ('wanted', 'tracing', 'done', 'failed')),
	CONSTRAINT "showroom_lights_problem" CHECK (char_length("commerce"."showroom_lights"."problem") <= 200)
);
--> statement-breakpoint
ALTER TABLE "commerce"."showroom_lights" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "commerce"."showroom_lights" ADD CONSTRAINT "showroom_lights_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."showroom_lights" ADD CONSTRAINT "showroom_lights_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "commerce"."pages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "showroom_lights_store_idx" ON "commerce"."showroom_lights" USING btree ("store_id");--> statement-breakpoint
CREATE INDEX "showroom_lights_page_idx" ON "commerce"."showroom_lights" USING btree ("page_id");--> statement-breakpoint
CREATE INDEX "showroom_lights_queue_idx" ON "commerce"."showroom_lights" USING btree ("asked_at") WHERE "commerce"."showroom_lights"."status" in ('wanted', 'tracing');--> statement-breakpoint
CREATE INDEX "pages_photo_idx" ON "commerce"."pages" USING btree ("updated_at") WHERE jsonb_path_exists("commerce"."pages"."published", '$.**.photo ? (@ == true)');