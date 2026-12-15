CREATE TABLE "commerce"."course_narrations" (
	"store_id" uuid NOT NULL,
	"lesson_id" uuid NOT NULL,
	"voice" text NOT NULL,
	"rate" integer DEFAULT 0 NOT NULL,
	"state" text DEFAULT 'waiting' NOT NULL,
	"problem" text,
	"tries" integer DEFAULT 0 NOT NULL,
	"path" text,
	"made_voice" text,
	"hash" text,
	"seconds" integer,
	"characters" integer,
	"made_at" timestamp with time zone,
	"asked_by" uuid,
	"asked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"claimed_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "course_narrations_store_id_lesson_id_pk" PRIMARY KEY("store_id","lesson_id"),
	CONSTRAINT "course_narrations_state" CHECK ("commerce"."course_narrations"."state" in ('waiting', 'making', 'made', 'failed')),
	CONSTRAINT "course_narrations_problem" CHECK ("commerce"."course_narrations"."problem" is null or "commerce"."course_narrations"."problem" in ('no_text', 'too_long', 'ceiling', 'speech', 'storage')),
	CONSTRAINT "course_narrations_failed" CHECK (("commerce"."course_narrations"."state" = 'failed') = ("commerce"."course_narrations"."problem" is not null)),
	CONSTRAINT "course_narrations_voice" CHECK ("commerce"."course_narrations"."voice" ~ '^[a-z]{2}-[A-Z]{2}-[A-Za-z]{2,40}Neural$' and ("commerce"."course_narrations"."made_voice" is null or "commerce"."course_narrations"."made_voice" ~ '^[a-z]{2}-[A-Z]{2}-[A-Za-z]{2,40}Neural$')),
	CONSTRAINT "course_narrations_rate" CHECK ("commerce"."course_narrations"."rate" between -50 and 50),
	CONSTRAINT "course_narrations_file" CHECK (("commerce"."course_narrations"."path" is null) = ("commerce"."course_narrations"."made_at" is null) and coalesce(char_length("commerce"."course_narrations"."path"), 0) <= 300 and coalesce(char_length("commerce"."course_narrations"."hash"), 0) <= 64),
	CONSTRAINT "course_narrations_amounts" CHECK ("commerce"."course_narrations"."tries" >= 0 and coalesce("commerce"."course_narrations"."seconds", 0) >= 0 and coalesce("commerce"."course_narrations"."characters", 0) >= 0)
);
--> statement-breakpoint
ALTER TABLE "commerce"."course_narrations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "commerce"."course_narrations" ADD CONSTRAINT "course_narrations_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."course_narrations" ADD CONSTRAINT "course_narrations_asked_by_accounts_id_fk" FOREIGN KEY ("asked_by") REFERENCES "commerce"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."course_narrations" ADD CONSTRAINT "course_narrations_lesson_fk" FOREIGN KEY ("store_id","lesson_id") REFERENCES "commerce"."course_lessons"("store_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "course_narrations_work_idx" ON "commerce"."course_narrations" USING btree ("asked_at") WHERE "commerce"."course_narrations"."state" in ('waiting', 'making');--> statement-breakpoint
CREATE INDEX "course_narrations_asked_by_idx" ON "commerce"."course_narrations" USING btree ("asked_by");