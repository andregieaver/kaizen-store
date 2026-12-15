CREATE TABLE "commerce"."course_starts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"market_code" text NOT NULL,
	"locale" text NOT NULL,
	"emails" boolean DEFAULT true NOT NULL,
	"emailed_on" date,
	"token" text NOT NULL,
	CONSTRAINT "course_starts_learner_key" UNIQUE("course_id","customer_id"),
	CONSTRAINT "course_starts_token_key" UNIQUE("token"),
	CONSTRAINT "course_starts_market" CHECK (char_length("commerce"."course_starts"."market_code") between 1 and 16),
	CONSTRAINT "course_starts_locale" CHECK (char_length("commerce"."course_starts"."locale") between 2 and 35),
	CONSTRAINT "course_starts_token" CHECK ("commerce"."course_starts"."token" ~ '^[A-Za-z0-9_-]{43}$')
);
--> statement-breakpoint
ALTER TABLE "commerce"."course_starts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "commerce"."course_lessons" ADD COLUMN "open_days" integer;--> statement-breakpoint
ALTER TABLE "commerce"."course_lessons" ADD COLUMN "open_on" date;--> statement-breakpoint
ALTER TABLE "commerce"."course_starts" ADD CONSTRAINT "course_starts_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."course_starts" ADD CONSTRAINT "course_starts_course_fk" FOREIGN KEY ("store_id","course_id") REFERENCES "commerce"."courses"("store_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."course_starts" ADD CONSTRAINT "course_starts_customer_fk" FOREIGN KEY ("store_id","customer_id") REFERENCES "commerce"."customers"("store_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "course_starts_customer_idx" ON "commerce"."course_starts" USING btree ("store_id","customer_id");--> statement-breakpoint
CREATE INDEX "course_starts_course_idx" ON "commerce"."course_starts" USING btree ("store_id","course_id","started_at");--> statement-breakpoint
ALTER TABLE "commerce"."course_lessons" ADD CONSTRAINT "course_lessons_open_days" CHECK ("commerce"."course_lessons"."open_days" is null or "commerce"."course_lessons"."open_days" between 1 and 365);--> statement-breakpoint
ALTER TABLE "commerce"."course_lessons" ADD CONSTRAINT "course_lessons_opens_once" CHECK ("commerce"."course_lessons"."open_days" is null or "commerce"."course_lessons"."open_on" is null);