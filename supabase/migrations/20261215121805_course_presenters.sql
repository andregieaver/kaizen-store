CREATE TABLE "commerce"."course_presenters" (
	"store_id" uuid NOT NULL,
	"lesson_id" uuid NOT NULL,
	"presenter" text NOT NULL,
	"pose" text NOT NULL,
	"voice" text NOT NULL,
	"rate" integer DEFAULT 0 NOT NULL,
	"place" text DEFAULT 'corner' NOT NULL,
	"state" text DEFAULT 'waiting' NOT NULL,
	"problem" text,
	"tries" integer DEFAULT 0 NOT NULL,
	"estimate" integer DEFAULT 0 NOT NULL,
	"job" text,
	"sent_at" timestamp with time zone,
	"checked_at" timestamp with time zone,
	"path" text,
	"made_presenter" text,
	"made_voice" text,
	"hash" text,
	"seconds" integer,
	"bytes" integer,
	"made_at" timestamp with time zone,
	"cues" jsonb,
	"marks" jsonb,
	"asked_by" uuid,
	"asked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"claimed_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "course_presenters_store_id_lesson_id_pk" PRIMARY KEY("store_id","lesson_id"),
	CONSTRAINT "course_presenters_state" CHECK ("commerce"."course_presenters"."state" in ('waiting', 'making', 'made', 'failed')),
	CONSTRAINT "course_presenters_problem" CHECK ("commerce"."course_presenters"."problem" is null or "commerce"."course_presenters"."problem" in ('no_text', 'too_long', 'ceiling', 'avatar', 'storage', 'too_big')),
	CONSTRAINT "course_presenters_failed" CHECK (("commerce"."course_presenters"."state" = 'failed') = ("commerce"."course_presenters"."problem" is not null)),
	CONSTRAINT "course_presenters_presenter" CHECK ("commerce"."course_presenters"."presenter" in ('lisa', 'harry', 'lori', 'max', 'meg') and ("commerce"."course_presenters"."made_presenter" is null or "commerce"."course_presenters"."made_presenter" in ('lisa', 'harry', 'lori', 'max', 'meg')) and "commerce"."course_presenters"."pose" ~ '^[a-z][a-z-]{1,39}$'),
	CONSTRAINT "course_presenters_voice" CHECK ("commerce"."course_presenters"."voice" ~ '^[a-z]{2}-[A-Z]{2}-[A-Za-z]{2,40}Neural$' and ("commerce"."course_presenters"."made_voice" is null or "commerce"."course_presenters"."made_voice" ~ '^[a-z]{2}-[A-Z]{2}-[A-Za-z]{2,40}Neural$')),
	CONSTRAINT "course_presenters_rate" CHECK ("commerce"."course_presenters"."rate" between -50 and 50),
	CONSTRAINT "course_presenters_place" CHECK ("commerce"."course_presenters"."place" in ('corner', 'beside')),
	CONSTRAINT "course_presenters_job" CHECK (coalesce(char_length("commerce"."course_presenters"."job"), 0) <= 64 and ("commerce"."course_presenters"."job" is null or "commerce"."course_presenters"."sent_at" is not null)),
	CONSTRAINT "course_presenters_file" CHECK (("commerce"."course_presenters"."path" is null) = ("commerce"."course_presenters"."made_at" is null) and coalesce(char_length("commerce"."course_presenters"."path"), 0) <= 300 and coalesce(char_length("commerce"."course_presenters"."hash"), 0) <= 64),
	CONSTRAINT "course_presenters_amounts" CHECK ("commerce"."course_presenters"."tries" >= 0 and "commerce"."course_presenters"."estimate" between 0 and 3600 and coalesce("commerce"."course_presenters"."seconds", 0) >= 0 and coalesce("commerce"."course_presenters"."bytes", 0) >= 0),
	CONSTRAINT "course_presenters_cues" CHECK ("commerce"."course_presenters"."cues" is null or (jsonb_typeof("commerce"."course_presenters"."cues") = 'array' and octet_length("commerce"."course_presenters"."cues"::text) <= 300000)),
	CONSTRAINT "course_presenters_marks" CHECK ("commerce"."course_presenters"."marks" is null or (jsonb_typeof("commerce"."course_presenters"."marks") = 'array' and jsonb_array_length("commerce"."course_presenters"."marks") <= 100))
);
--> statement-breakpoint
ALTER TABLE "commerce"."course_presenters" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "commerce"."course_presenters" ADD CONSTRAINT "course_presenters_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."course_presenters" ADD CONSTRAINT "course_presenters_asked_by_accounts_id_fk" FOREIGN KEY ("asked_by") REFERENCES "commerce"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."course_presenters" ADD CONSTRAINT "course_presenters_lesson_fk" FOREIGN KEY ("store_id","lesson_id") REFERENCES "commerce"."course_lessons"("store_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "course_presenters_work_idx" ON "commerce"."course_presenters" USING btree ("asked_at") WHERE "commerce"."course_presenters"."state" in ('waiting', 'making');--> statement-breakpoint
CREATE INDEX "course_presenters_asked_by_idx" ON "commerce"."course_presenters" USING btree ("asked_by");