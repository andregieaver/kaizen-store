CREATE TABLE "commerce"."push_devices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"platform" text NOT NULL,
	"token" text NOT NULL,
	"device" text DEFAULT '' NOT NULL,
	"failures" integer DEFAULT 0 NOT NULL,
	"last_sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "push_devices_token_store_key" UNIQUE("token","store_id"),
	CONSTRAINT "push_devices_platform" CHECK ("commerce"."push_devices"."platform" in ('android', 'ios')),
	CONSTRAINT "push_devices_token" CHECK (length("commerce"."push_devices"."token") between 32 and 4096),
	CONSTRAINT "push_devices_device" CHECK (length("commerce"."push_devices"."device") <= 60)
);
--> statement-breakpoint
ALTER TABLE "commerce"."push_devices" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "commerce"."push_devices" ADD CONSTRAINT "push_devices_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "commerce"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."push_devices" ADD CONSTRAINT "push_devices_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "push_devices_store_idx" ON "commerce"."push_devices" USING btree ("store_id");--> statement-breakpoint
CREATE INDEX "push_devices_account_idx" ON "commerce"."push_devices" USING btree ("account_id","store_id");