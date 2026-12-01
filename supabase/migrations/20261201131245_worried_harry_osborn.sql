CREATE TABLE "commerce"."pim_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"entity_id" text NOT NULL,
	"product_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pim_links_entity_key" UNIQUE("store_id","entity_id"),
	CONSTRAINT "pim_links_entity" CHECK ("commerce"."pim_links"."entity_id" ~ '^[0-9]{1,12}$')
);
--> statement-breakpoint
ALTER TABLE "commerce"."pim_links" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "commerce"."pim_connections" ADD COLUMN "copy" jsonb;--> statement-breakpoint
ALTER TABLE "commerce"."pim_links" ADD CONSTRAINT "pim_links_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."pim_links" ADD CONSTRAINT "pim_links_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "commerce"."products"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pim_links_product_idx" ON "commerce"."pim_links" USING btree ("product_id");--> statement-breakpoint
ALTER TABLE "commerce"."pim_connections" ADD CONSTRAINT "pim_connections_copy" CHECK ("commerce"."pim_connections"."copy" is null or (jsonb_typeof("commerce"."pim_connections"."copy") = 'object' and octet_length("commerce"."pim_connections"."copy"::text) < 500000));