CREATE TABLE "commerce"."page_gifts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid,
	"page_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"opens" integer DEFAULT 0 NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_by" uuid,
	CONSTRAINT "page_gifts_token" CHECK ("commerce"."page_gifts"."token_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "page_gifts_expiry" CHECK ("commerce"."page_gifts"."expires_at" > "commerce"."page_gifts"."created_at" and "commerce"."page_gifts"."expires_at" <= "commerce"."page_gifts"."created_at" + interval '366 days'),
	CONSTRAINT "page_gifts_opens" CHECK ("commerce"."page_gifts"."opens" >= 0)
);
--> statement-breakpoint
ALTER TABLE "commerce"."page_gifts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "commerce"."page_gifts" ADD CONSTRAINT "page_gifts_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."page_gifts" ADD CONSTRAINT "page_gifts_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "commerce"."pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."page_gifts" ADD CONSTRAINT "page_gifts_created_by_accounts_id_fk" FOREIGN KEY ("created_by") REFERENCES "commerce"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."page_gifts" ADD CONSTRAINT "page_gifts_revoked_by_accounts_id_fk" FOREIGN KEY ("revoked_by") REFERENCES "commerce"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."page_gifts" ADD CONSTRAINT "page_gifts_store_page_fk" FOREIGN KEY ("store_id","page_id") REFERENCES "commerce"."pages"("store_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "page_gifts_token_idx" ON "commerce"."page_gifts" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "page_gifts_page_idx" ON "commerce"."page_gifts" USING btree ("page_id","created_at");--> statement-breakpoint
CREATE INDEX "page_gifts_store_idx" ON "commerce"."page_gifts" USING btree ("store_id","page_id");--> statement-breakpoint
CREATE INDEX "page_gifts_created_by_idx" ON "commerce"."page_gifts" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "page_gifts_revoked_by_idx" ON "commerce"."page_gifts" USING btree ("revoked_by");