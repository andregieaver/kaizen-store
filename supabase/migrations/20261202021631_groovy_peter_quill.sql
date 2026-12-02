ALTER TABLE "commerce"."plan_apps" DROP CONSTRAINT "plan_apps_product_app_key";--> statement-breakpoint
DROP INDEX "commerce"."organisation_billing_price_idx";--> statement-breakpoint
DROP INDEX "commerce"."store_billing_price_idx";--> statement-breakpoint
ALTER TABLE "commerce"."plan_apps" ADD CONSTRAINT "plan_apps_product_app_key" PRIMARY KEY("product_id","app_id");--> statement-breakpoint
CREATE INDEX "account_email_changes_requested_by_idx" ON "commerce"."account_email_changes" USING btree ("requested_by");--> statement-breakpoint
CREATE INDEX "organisation_billing_price_plan_idx" ON "commerce"."organisation_billing" USING btree ("price_id","plan_id");--> statement-breakpoint
CREATE INDEX "store_apps_created_by_idx" ON "commerce"."store_apps" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "store_billing_price_plan_idx" ON "commerce"."store_billing" USING btree ("price_id","plan_id");--> statement-breakpoint
CREATE INDEX "subscriptions_app_idx" ON "commerce"."subscriptions" USING btree ("app_id") WHERE "commerce"."subscriptions"."app_id" is not null;