CREATE TABLE "commerce"."auction_bidders" (
	"store_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"shipping_address" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"stripe_account" text,
	"mode" text,
	"stripe_customer" text,
	"payment_method" text,
	"card_label" text DEFAULT '' NOT NULL,
	"setup_session" text,
	"consent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auction_bidders_store_id_customer_id_pk" PRIMARY KEY("store_id","customer_id"),
	CONSTRAINT "auction_bidders_mode" CHECK ("commerce"."auction_bidders"."mode" is null or "commerce"."auction_bidders"."mode" in ('test', 'live')),
	CONSTRAINT "auction_bidders_card" CHECK ("commerce"."auction_bidders"."payment_method" is null or ("commerce"."auction_bidders"."stripe_account" is not null and "commerce"."auction_bidders"."mode" is not null and "commerce"."auction_bidders"."stripe_customer" is not null and "commerce"."auction_bidders"."consent_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "commerce"."auction_bidders" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "commerce"."auction_bidders" ADD CONSTRAINT "auction_bidders_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."auction_bidders" ADD CONSTRAINT "auction_bidders_customer_fk" FOREIGN KEY ("store_id","customer_id") REFERENCES "commerce"."customers"("store_id","id") ON DELETE no action ON UPDATE no action;