CREATE TABLE "commerce"."auction_bids" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"lot_id" uuid NOT NULL,
	"customer_id" uuid,
	"max_minor" bigint NOT NULL,
	"placed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"removed_at" timestamp with time zone,
	CONSTRAINT "auction_bids_max" CHECK ("commerce"."auction_bids"."max_minor" > 0)
);
--> statement-breakpoint
ALTER TABLE "commerce"."auction_bids" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "commerce"."auction_lots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"variant_id" uuid NOT NULL,
	"page_id" uuid,
	"market_code" char(2) NOT NULL,
	"currency" char(3) NOT NULL,
	"start_minor" bigint NOT NULL,
	"price_minor" bigint NOT NULL,
	"soft_seconds" integer NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"leader_bid_id" uuid,
	"bid_count" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"order_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auction_lots_store_id_key" UNIQUE("store_id","id"),
	CONSTRAINT "auction_lots_status" CHECK ("commerce"."auction_lots"."status" in ('open', 'settling', 'unpaid', 'sold', 'lapsed', 'cancelled')),
	CONSTRAINT "auction_lots_amounts" CHECK ("commerce"."auction_lots"."start_minor" > 0 and "commerce"."auction_lots"."price_minor" >= "commerce"."auction_lots"."start_minor" and "commerce"."auction_lots"."bid_count" >= 0),
	CONSTRAINT "auction_lots_soft" CHECK ("commerce"."auction_lots"."soft_seconds" between 0 and 3600)
);
--> statement-breakpoint
ALTER TABLE "commerce"."auction_lots" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "commerce"."auction_bids" ADD CONSTRAINT "auction_bids_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."auction_bids" ADD CONSTRAINT "auction_bids_lot_fk" FOREIGN KEY ("store_id","lot_id") REFERENCES "commerce"."auction_lots"("store_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."auction_bids" ADD CONSTRAINT "auction_bids_customer_fk" FOREIGN KEY ("store_id","customer_id") REFERENCES "commerce"."customers"("store_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."auction_lots" ADD CONSTRAINT "auction_lots_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."auction_lots" ADD CONSTRAINT "auction_lots_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "commerce"."pages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."auction_lots" ADD CONSTRAINT "auction_lots_product_fk" FOREIGN KEY ("store_id","product_id") REFERENCES "commerce"."products"("store_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."auction_lots" ADD CONSTRAINT "auction_lots_variant_fk" FOREIGN KEY ("store_id","variant_id") REFERENCES "commerce"."product_variants"("store_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."auction_lots" ADD CONSTRAINT "auction_lots_order_fk" FOREIGN KEY ("store_id","order_id") REFERENCES "commerce"."orders"("store_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auction_bids_lot_idx" ON "commerce"."auction_bids" USING btree ("store_id","lot_id","placed_at");--> statement-breakpoint
CREATE INDEX "auction_bids_customer_idx" ON "commerce"."auction_bids" USING btree ("store_id","customer_id") WHERE "commerce"."auction_bids"."customer_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "auction_lots_holding_idx" ON "commerce"."auction_lots" USING btree ("store_id","product_id") WHERE "commerce"."auction_lots"."status" in ('open', 'settling', 'unpaid');--> statement-breakpoint
CREATE INDEX "auction_lots_due_idx" ON "commerce"."auction_lots" USING btree ("ends_at") WHERE "commerce"."auction_lots"."status" = 'open';--> statement-breakpoint
CREATE INDEX "auction_lots_product_idx" ON "commerce"."auction_lots" USING btree ("store_id","product_id","created_at");--> statement-breakpoint
CREATE INDEX "auction_lots_variant_idx" ON "commerce"."auction_lots" USING btree ("store_id","variant_id");--> statement-breakpoint
CREATE INDEX "auction_lots_order_idx" ON "commerce"."auction_lots" USING btree ("store_id","order_id") WHERE "commerce"."auction_lots"."order_id" is not null;--> statement-breakpoint
CREATE INDEX "auction_lots_page_idx" ON "commerce"."auction_lots" USING btree ("page_id") WHERE "commerce"."auction_lots"."page_id" is not null;