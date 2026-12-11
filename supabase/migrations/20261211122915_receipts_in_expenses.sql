CREATE TABLE "commerce"."expense_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"vendor" text NOT NULL,
	"secret_encrypted" text NOT NULL,
	"secret_hint" text NOT NULL,
	"team_id" text,
	"due_at" timestamp with time zone DEFAULT now() NOT NULL,
	"synced_at" timestamp with time zone,
	"invoices_kept" integer DEFAULT 0 NOT NULL,
	"spend_minor" bigint,
	"spend_usage_minor" bigint,
	"spend_currency" char(3),
	"spend_from" date,
	"spend_until" date,
	"spend_through" timestamp with time zone,
	"problem" text,
	"problem_at" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "expense_connections_vendor_key" UNIQUE("store_id","vendor"),
	CONSTRAINT "expense_connections_vendor" CHECK ("commerce"."expense_connections"."vendor" in ('vercel', 'anthropic')),
	CONSTRAINT "expense_connections_secret" CHECK ("commerce"."expense_connections"."secret_encrypted" like 'v_.%' and length("commerce"."expense_connections"."secret_hint") between 1 and 40),
	CONSTRAINT "expense_connections_team" CHECK ("commerce"."expense_connections"."team_id" is null or ("commerce"."expense_connections"."vendor" = 'vercel' and "commerce"."expense_connections"."team_id" ~ '^team_[A-Za-z0-9]{1,64}$')),
	CONSTRAINT "expense_connections_spend" CHECK (("commerce"."expense_connections"."spend_minor" is null) = ("commerce"."expense_connections"."spend_currency" is null) and ("commerce"."expense_connections"."spend_minor" is null) = ("commerce"."expense_connections"."spend_from" is null)
          and coalesce("commerce"."expense_connections"."spend_minor" >= 0 and "commerce"."expense_connections"."spend_usage_minor" between 0 and "commerce"."expense_connections"."spend_minor", true)
          and coalesce("commerce"."expense_connections"."spend_until" > "commerce"."expense_connections"."spend_from", true)),
	CONSTRAINT "expense_connections_problem" CHECK ("commerce"."expense_connections"."problem" is null or "commerce"."expense_connections"."problem" in ('key', 'access', 'unavailable'))
);
--> statement-breakpoint
ALTER TABLE "commerce"."expense_connections" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "commerce"."books_inbox" ADD COLUMN "source" text DEFAULT 'email' NOT NULL;--> statement-breakpoint
ALTER TABLE "commerce"."books_inbox" ADD COLUMN "external_id" text;--> statement-breakpoint
ALTER TABLE "commerce"."books_inbox" ADD COLUMN "document_number" text;--> statement-breakpoint
ALTER TABLE "commerce"."books_inbox" ADD COLUMN "amount_minor" bigint;--> statement-breakpoint
ALTER TABLE "commerce"."books_inbox" ADD COLUMN "currency" char(3);--> statement-breakpoint
ALTER TABLE "commerce"."books_inbox" ADD COLUMN "expense_id" uuid;--> statement-breakpoint
ALTER TABLE "commerce"."expense_connections" ADD CONSTRAINT "expense_connections_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."expense_connections" ADD CONSTRAINT "expense_connections_created_by_accounts_id_fk" FOREIGN KEY ("created_by") REFERENCES "commerce"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "expense_connections_due_idx" ON "commerce"."expense_connections" USING btree ("due_at");--> statement-breakpoint
CREATE INDEX "expense_connections_created_by_idx" ON "commerce"."expense_connections" USING btree ("created_by");--> statement-breakpoint
CREATE UNIQUE INDEX "books_inbox_external_key" ON "commerce"."books_inbox" USING btree ("store_id","external_id") WHERE "commerce"."books_inbox"."external_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "books_inbox_expense_key" ON "commerce"."books_inbox" USING btree ("store_id","expense_id") WHERE "commerce"."books_inbox"."expense_id" is not null;--> statement-breakpoint
ALTER TABLE "commerce"."books_inbox" ADD CONSTRAINT "books_inbox_source" CHECK ("commerce"."books_inbox"."source" in ('email', 'vercel') and ("commerce"."books_inbox"."source" = 'email') = ("commerce"."books_inbox"."external_id" is null));--> statement-breakpoint
ALTER TABLE "commerce"."books_inbox" ADD CONSTRAINT "books_inbox_fetched" CHECK (("commerce"."books_inbox"."external_id" is null or ("commerce"."books_inbox"."external_id" like "commerce"."books_inbox"."source" || ':%' and length("commerce"."books_inbox"."external_id") <= 200))
          and ("commerce"."books_inbox"."amount_minor" is null) = ("commerce"."books_inbox"."currency" is null) and coalesce("commerce"."books_inbox"."amount_minor" >= 0, true)
          and coalesce(length("commerce"."books_inbox"."document_number") between 1 and 80, true));