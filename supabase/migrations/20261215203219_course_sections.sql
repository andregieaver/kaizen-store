CREATE TABLE "commerce"."course_sections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"title" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "course_sections_store_id_key" UNIQUE("store_id","id"),
	CONSTRAINT "course_sections_title" CHECK ("commerce"."course_sections"."title" = btrim("commerce"."course_sections"."title") and char_length("commerce"."course_sections"."title") between 1 and 120)
);
--> statement-breakpoint
ALTER TABLE "commerce"."course_sections" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "commerce"."course_sections" ADD CONSTRAINT "course_sections_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."course_sections" ADD CONSTRAINT "course_sections_course_fk" FOREIGN KEY ("store_id","course_id") REFERENCES "commerce"."courses"("store_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "course_sections_order_idx" ON "commerce"."course_sections" USING btree ("store_id","course_id","position");