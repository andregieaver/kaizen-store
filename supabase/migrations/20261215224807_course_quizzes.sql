CREATE TABLE "commerce"."course_quiz_results" (
	"store_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"lesson_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"best_right" integer NOT NULL,
	"total" integer NOT NULL,
	"passed" boolean DEFAULT false NOT NULL,
	"tries" integer DEFAULT 1 NOT NULL,
	"first_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_at" timestamp with time zone DEFAULT now() NOT NULL,
	"passed_at" timestamp with time zone,
	CONSTRAINT "course_quiz_results_store_id_lesson_id_customer_id_pk" PRIMARY KEY("store_id","lesson_id","customer_id"),
	CONSTRAINT "course_quiz_results_counts" CHECK ("commerce"."course_quiz_results"."total" between 1 and 100 and "commerce"."course_quiz_results"."best_right" between 0 and "commerce"."course_quiz_results"."total" and "commerce"."course_quiz_results"."tries" >= 1),
	CONSTRAINT "course_quiz_results_passed" CHECK ("commerce"."course_quiz_results"."passed" = ("commerce"."course_quiz_results"."passed_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "commerce"."course_quiz_results" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "commerce"."course_lessons" ADD COLUMN "quiz" jsonb;--> statement-breakpoint
ALTER TABLE "commerce"."course_quiz_results" ADD CONSTRAINT "course_quiz_results_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."course_quiz_results" ADD CONSTRAINT "course_quiz_results_course_fk" FOREIGN KEY ("store_id","course_id") REFERENCES "commerce"."courses"("store_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."course_quiz_results" ADD CONSTRAINT "course_quiz_results_lesson_fk" FOREIGN KEY ("store_id","lesson_id") REFERENCES "commerce"."course_lessons"("store_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."course_quiz_results" ADD CONSTRAINT "course_quiz_results_customer_fk" FOREIGN KEY ("store_id","customer_id") REFERENCES "commerce"."customers"("store_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "course_quiz_results_learner_idx" ON "commerce"."course_quiz_results" USING btree ("store_id","customer_id","course_id");--> statement-breakpoint
CREATE INDEX "course_quiz_results_course_idx" ON "commerce"."course_quiz_results" USING btree ("store_id","course_id");--> statement-breakpoint
ALTER TABLE "commerce"."course_lessons" ADD CONSTRAINT "course_lessons_quiz" CHECK ("commerce"."course_lessons"."quiz" is null or (jsonb_typeof("commerce"."course_lessons"."quiz") = 'object' and octet_length("commerce"."course_lessons"."quiz"::text) <= 20000));