CREATE TABLE "commerce"."plan_apps" (
	"store_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"app_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plan_apps_product_app_key" UNIQUE("product_id","app_id")
);
--> statement-breakpoint
ALTER TABLE "commerce"."plan_apps" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "commerce"."store_apps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"name" text NOT NULL,
	"app_url" text NOT NULL,
	"app_paths" text[] DEFAULT '{}'::text[] NOT NULL,
	"token_id" uuid,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "store_apps_name" CHECK (char_length("commerce"."store_apps"."name") between 1 and 80),
	CONSTRAINT "store_apps_url" CHECK ("commerce"."store_apps"."app_url" ~ '^https://[a-z0-9.-]+(:[0-9]+)?$'),
	CONSTRAINT "store_apps_paths" CHECK (cardinality("commerce"."store_apps"."app_paths") <= 20)
);
--> statement-breakpoint
ALTER TABLE "commerce"."store_apps" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "commerce"."carts" ADD COLUMN "app_id" uuid;--> statement-breakpoint
ALTER TABLE "commerce"."carts" ADD COLUMN "app_ref" text;--> statement-breakpoint
ALTER TABLE "commerce"."orders" ADD COLUMN "app_id" uuid;--> statement-breakpoint
ALTER TABLE "commerce"."orders" ADD COLUMN "app_ref" text;--> statement-breakpoint
ALTER TABLE "commerce"."subscriptions" ADD COLUMN "app_id" uuid;--> statement-breakpoint
ALTER TABLE "commerce"."subscriptions" ADD COLUMN "app_ref" text;--> statement-breakpoint
ALTER TABLE "commerce"."webhook_endpoints" ADD COLUMN "store_app_id" uuid;--> statement-breakpoint
ALTER TABLE "commerce"."plan_apps" ADD CONSTRAINT "plan_apps_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."plan_apps" ADD CONSTRAINT "plan_apps_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "commerce"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."plan_apps" ADD CONSTRAINT "plan_apps_app_id_store_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "commerce"."store_apps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."store_apps" ADD CONSTRAINT "store_apps_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."store_apps" ADD CONSTRAINT "store_apps_token_id_api_tokens_id_fk" FOREIGN KEY ("token_id") REFERENCES "commerce"."api_tokens"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."store_apps" ADD CONSTRAINT "store_apps_created_by_accounts_id_fk" FOREIGN KEY ("created_by") REFERENCES "commerce"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "plan_apps_app_idx" ON "commerce"."plan_apps" USING btree ("app_id");--> statement-breakpoint
CREATE INDEX "plan_apps_store_idx" ON "commerce"."plan_apps" USING btree ("store_id");--> statement-breakpoint
CREATE INDEX "store_apps_store_idx" ON "commerce"."store_apps" USING btree ("store_id");--> statement-breakpoint
CREATE INDEX "store_apps_token_idx" ON "commerce"."store_apps" USING btree ("token_id");--> statement-breakpoint
ALTER TABLE "commerce"."subscriptions" ADD CONSTRAINT "subscriptions_app_id_store_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "commerce"."store_apps"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."webhook_endpoints" ADD CONSTRAINT "webhook_endpoints_store_app_id_store_apps_id_fk" FOREIGN KEY ("store_app_id") REFERENCES "commerce"."store_apps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "subscriptions_app_ref_idx" ON "commerce"."subscriptions" USING btree ("store_id","app_id","app_ref") WHERE "commerce"."subscriptions"."app_ref" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "webhook_endpoints_store_app_key" ON "commerce"."webhook_endpoints" USING btree ("store_app_id");--> statement-breakpoint
ALTER TABLE "commerce"."subscriptions" ADD CONSTRAINT "subscriptions_app_ref" CHECK ("commerce"."subscriptions"."app_ref" is null or char_length("commerce"."subscriptions"."app_ref") between 1 and 200);