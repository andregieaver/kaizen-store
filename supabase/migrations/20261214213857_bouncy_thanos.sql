CREATE TABLE "commerce"."course_lessons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"body" jsonb,
	"video_url" text,
	"minutes" integer,
	"preview" boolean DEFAULT false NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "course_lessons_store_id_key" UNIQUE("store_id","id"),
	CONSTRAINT "course_lessons_slug_key" UNIQUE("course_id","slug"),
	CONSTRAINT "course_lessons_title" CHECK ("commerce"."course_lessons"."title" = btrim("commerce"."course_lessons"."title") and char_length("commerce"."course_lessons"."title") between 1 and 120),
	CONSTRAINT "course_lessons_slug" CHECK ("commerce"."course_lessons"."slug" ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
	CONSTRAINT "course_lessons_video" CHECK ("commerce"."course_lessons"."video_url" is null or char_length("commerce"."course_lessons"."video_url") <= 2000),
	CONSTRAINT "course_lessons_body" CHECK ("commerce"."course_lessons"."body" is null or (jsonb_typeof("commerce"."course_lessons"."body") = 'object' and octet_length("commerce"."course_lessons"."body"::text) <= 200000)),
	CONSTRAINT "course_lessons_minutes" CHECK ("commerce"."course_lessons"."minutes" is null or "commerce"."course_lessons"."minutes" between 1 and 600)
);
--> statement-breakpoint
ALTER TABLE "commerce"."course_lessons" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "commerce"."course_progress" (
	"store_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"lesson_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"done_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "course_progress_lesson_id_customer_id_pk" PRIMARY KEY("lesson_id","customer_id")
);
--> statement-breakpoint
ALTER TABLE "commerce"."course_progress" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "commerce"."courses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"summary" text,
	"image_url" text,
	"status" text DEFAULT 'draft' NOT NULL,
	"gate" jsonb,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"published_at" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "courses_store_id_key" UNIQUE("store_id","id"),
	CONSTRAINT "courses_slug_key" UNIQUE("store_id","slug"),
	CONSTRAINT "courses_title" CHECK ("commerce"."courses"."title" = btrim("commerce"."courses"."title") and char_length("commerce"."courses"."title") between 1 and 120),
	CONSTRAINT "courses_summary" CHECK ("commerce"."courses"."summary" is null or char_length("commerce"."courses"."summary") <= 600),
	CONSTRAINT "courses_image" CHECK ("commerce"."courses"."image_url" is null or char_length("commerce"."courses"."image_url") <= 2000),
	CONSTRAINT "courses_slug" CHECK ("commerce"."courses"."slug" ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
	CONSTRAINT "courses_status" CHECK ("commerce"."courses"."status" in ('draft', 'published')),
	CONSTRAINT "courses_gate" CHECK ("commerce"."courses"."gate" is null or jsonb_typeof("commerce"."courses"."gate") = 'object'),
	CONSTRAINT "courses_published" CHECK ("commerce"."courses"."status" = 'draft' or "commerce"."courses"."published_at" is not null)
);
--> statement-breakpoint
ALTER TABLE "commerce"."courses" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "commerce"."access_requests" DROP CONSTRAINT "access_requests_extensions";--> statement-breakpoint
ALTER TABLE "commerce"."audit_log" DROP CONSTRAINT "audit_log_area";--> statement-breakpoint
ALTER TABLE "commerce"."extensions" DROP CONSTRAINT "extensions_known";--> statement-breakpoint
ALTER TABLE "commerce"."store_roles" DROP CONSTRAINT "store_roles_permissions";--> statement-breakpoint
ALTER TABLE "commerce"."stores" DROP CONSTRAINT "stores_features";--> statement-breakpoint
ALTER TABLE "commerce"."course_lessons" ADD CONSTRAINT "course_lessons_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."course_lessons" ADD CONSTRAINT "course_lessons_course_fk" FOREIGN KEY ("store_id","course_id") REFERENCES "commerce"."courses"("store_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."course_progress" ADD CONSTRAINT "course_progress_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."course_progress" ADD CONSTRAINT "course_progress_course_fk" FOREIGN KEY ("store_id","course_id") REFERENCES "commerce"."courses"("store_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."course_progress" ADD CONSTRAINT "course_progress_lesson_fk" FOREIGN KEY ("store_id","lesson_id") REFERENCES "commerce"."course_lessons"("store_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."course_progress" ADD CONSTRAINT "course_progress_customer_fk" FOREIGN KEY ("store_id","customer_id") REFERENCES "commerce"."customers"("store_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."courses" ADD CONSTRAINT "courses_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."courses" ADD CONSTRAINT "courses_created_by_accounts_id_fk" FOREIGN KEY ("created_by") REFERENCES "commerce"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "course_lessons_order_idx" ON "commerce"."course_lessons" USING btree ("store_id","course_id","position");--> statement-breakpoint
CREATE INDEX "course_progress_learner_idx" ON "commerce"."course_progress" USING btree ("store_id","customer_id","course_id");--> statement-breakpoint
CREATE INDEX "course_progress_course_idx" ON "commerce"."course_progress" USING btree ("store_id","course_id","done_at");--> statement-breakpoint
CREATE INDEX "courses_order_idx" ON "commerce"."courses" USING btree ("store_id","status","sort_order");--> statement-breakpoint
CREATE INDEX "courses_created_by_idx" ON "commerce"."courses" USING btree ("created_by");--> statement-breakpoint
ALTER TABLE "commerce"."access_requests" ADD CONSTRAINT "access_requests_extensions" CHECK ("commerce"."access_requests"."extensions" <@ array['ab_testing', 'support_desk', 'email_automation', 'work', 'deals', 'social', 'projects', 'courses']::text[]);--> statement-breakpoint
ALTER TABLE "commerce"."audit_log" ADD CONSTRAINT "audit_log_area" CHECK ("commerce"."audit_log"."area" is null or "commerce"."audit_log"."area" in ('orders', 'products', 'customers', 'marketing', 'analytics', 'website', 'bookings', 'support', 'projects', 'courses', 'settings', 'billing', 'staff', 'books', 'platform', 'account'));--> statement-breakpoint
ALTER TABLE "commerce"."extensions" ADD CONSTRAINT "extensions_known" CHECK ("commerce"."extensions"."id" in ('ab_testing', 'support_desk', 'email_automation', 'work', 'deals', 'social', 'projects', 'courses'));--> statement-breakpoint
ALTER TABLE "commerce"."store_roles" ADD CONSTRAINT "store_roles_permissions" CHECK ("commerce"."store_roles"."permissions" <@ array['orders:read', 'orders:write', 'products:read', 'products:write', 'customers:read', 'customers:write', 'marketing:read', 'marketing:write', 'analytics:read', 'analytics:write', 'website:read', 'website:write', 'bookings:read', 'bookings:write', 'support:read', 'support:write', 'projects:read', 'projects:write', 'courses:read', 'courses:write', 'settings:read', 'settings:write', 'billing:read', 'staff:read', 'books:read', 'books:write']::text[]);--> statement-breakpoint
ALTER TABLE "commerce"."stores" ADD CONSTRAINT "stores_features" CHECK ("commerce"."stores"."features" <@ array['shop', 'subscriptions', 'boxes', 'appointments', 'bookings', 'countries', 'languages', 'currencies', 'business', 'bonus', 'referrals', 'gift_cards', 'reviews', 'sales', 'projects', 'courses']::text[]);