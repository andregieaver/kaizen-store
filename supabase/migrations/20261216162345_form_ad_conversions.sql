ALTER TABLE "commerce"."ad_conversions" DROP CONSTRAINT "ad_conversions_event";--> statement-breakpoint
ALTER TABLE "commerce"."ad_conversions" ALTER COLUMN "order_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "commerce"."ad_conversions" ADD COLUMN "submission_id" uuid;--> statement-breakpoint
ALTER TABLE "commerce"."form_submissions" ADD COLUMN "ad_consent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "commerce"."form_submissions" ADD COLUMN "ad_signals" jsonb;--> statement-breakpoint
ALTER TABLE "commerce"."form_submissions" ADD COLUMN "ad_email_hash" text;--> statement-breakpoint
ALTER TABLE "commerce"."ad_conversions" ADD CONSTRAINT "ad_conversions_submission_id_form_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "commerce"."form_submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."ad_conversions" ADD CONSTRAINT "ad_conversions_form_once" UNIQUE("submission_id","platform","event");--> statement-breakpoint
ALTER TABLE "commerce"."ad_conversions" ADD CONSTRAINT "ad_conversions_subject" CHECK (("commerce"."ad_conversions"."order_id" is not null and "commerce"."ad_conversions"."submission_id" is null and "commerce"."ad_conversions"."event" in ('begin_checkout', 'purchase'))
        or ("commerce"."ad_conversions"."order_id" is null and "commerce"."ad_conversions"."submission_id" is not null and "commerce"."ad_conversions"."event" in ('lead', 'sign_up')));--> statement-breakpoint
ALTER TABLE "commerce"."ad_conversions" ADD CONSTRAINT "ad_conversions_event" CHECK ("commerce"."ad_conversions"."event" in ('begin_checkout', 'purchase', 'lead', 'sign_up'));--> statement-breakpoint
ALTER TABLE "commerce"."form_submissions" ADD CONSTRAINT "form_submissions_ad_email_hash" CHECK ("commerce"."form_submissions"."ad_email_hash" is null or "commerce"."form_submissions"."ad_email_hash" ~ '^[0-9a-f]{64}$');--> statement-breakpoint
ALTER TABLE "commerce"."form_submissions" ADD CONSTRAINT "form_submissions_ad_consent" CHECK ("commerce"."form_submissions"."ad_consent_at" is not null or ("commerce"."form_submissions"."ad_signals" is null and "commerce"."form_submissions"."ad_email_hash" is null));