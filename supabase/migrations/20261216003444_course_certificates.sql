CREATE TABLE "commerce"."course_certificates" (
	"store_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"token" text NOT NULL,
	"name" text,
	"course_title" text NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"renamed_at" timestamp with time zone,
	"withdrawn_at" timestamp with time zone,
	CONSTRAINT "course_certificates_store_id_course_id_customer_id_pk" PRIMARY KEY("store_id","course_id","customer_id"),
	CONSTRAINT "course_certificates_token" CHECK ("commerce"."course_certificates"."token" ~ '^crt_[A-Za-z0-9_-]{22}$'),
	CONSTRAINT "course_certificates_name" CHECK ("commerce"."course_certificates"."name" is null or ("commerce"."course_certificates"."name" = btrim("commerce"."course_certificates"."name") and char_length("commerce"."course_certificates"."name") between 1 and 120)),
	CONSTRAINT "course_certificates_title" CHECK ("commerce"."course_certificates"."course_title" = btrim("commerce"."course_certificates"."course_title") and char_length("commerce"."course_certificates"."course_title") between 1 and 120)
);
--> statement-breakpoint
ALTER TABLE "commerce"."course_certificates" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "commerce"."courses" ADD COLUMN "certificates" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "commerce"."course_certificates" ADD CONSTRAINT "course_certificates_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."course_certificates" ADD CONSTRAINT "course_certificates_course_fk" FOREIGN KEY ("store_id","course_id") REFERENCES "commerce"."courses"("store_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."course_certificates" ADD CONSTRAINT "course_certificates_customer_fk" FOREIGN KEY ("store_id","customer_id") REFERENCES "commerce"."customers"("store_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "course_certificates_token_idx" ON "commerce"."course_certificates" USING btree ("store_id","token");--> statement-breakpoint
CREATE INDEX "course_certificates_learner_idx" ON "commerce"."course_certificates" USING btree ("store_id","customer_id");