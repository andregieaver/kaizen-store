CREATE TABLE "commerce"."pim_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"source" text DEFAULT 'inriver' NOT NULL,
	"host" text NOT NULL,
	"api_key_encrypted" text NOT NULL,
	"key_hint" text DEFAULT '' NOT NULL,
	"channel_id" text,
	"channel_name" text DEFAULT '' NOT NULL,
	"mapping" jsonb,
	"state" text DEFAULT 'setup' NOT NULL,
	"problem" text,
	"connected_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pim_connections_store_key" UNIQUE("store_id"),
	CONSTRAINT "pim_connections_source" CHECK ("commerce"."pim_connections"."source" in ('inriver')),
	CONSTRAINT "pim_connections_host" CHECK ("commerce"."pim_connections"."host" ~ '^api[a-z0-9-]{1,20}\.productmarketingcloud\.com$'),
	CONSTRAINT "pim_connections_state" CHECK ("commerce"."pim_connections"."state" in ('setup', 'mapped', 'paused')),
	CONSTRAINT "pim_connections_channel" CHECK ("commerce"."pim_connections"."channel_id" is null or "commerce"."pim_connections"."channel_id" ~ '^[0-9]{1,12}$'),
	CONSTRAINT "pim_connections_texts" CHECK (char_length("commerce"."pim_connections"."key_hint") <= 8 and char_length("commerce"."pim_connections"."channel_name") <= 200),
	CONSTRAINT "pim_connections_mapping" CHECK ("commerce"."pim_connections"."mapping" is null or (jsonb_typeof("commerce"."pim_connections"."mapping") = 'object' and octet_length("commerce"."pim_connections"."mapping"::text) < 200000)),
	CONSTRAINT "pim_connections_problem" CHECK ("commerce"."pim_connections"."problem" is null or "commerce"."pim_connections"."problem" ~ '^[a-z0-9_]{1,60}$')
);
--> statement-breakpoint
ALTER TABLE "commerce"."pim_connections" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "commerce"."pim_connections" ADD CONSTRAINT "pim_connections_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."pim_connections" ADD CONSTRAINT "pim_connections_connected_by_accounts_id_fk" FOREIGN KEY ("connected_by") REFERENCES "commerce"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pim_connections_connected_by_idx" ON "commerce"."pim_connections" USING btree ("connected_by");