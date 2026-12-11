CREATE TABLE "commerce"."expense_budget_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"year" integer NOT NULL,
	"category" text NOT NULL,
	"name" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"every" text NOT NULL,
	"paid_month" smallint,
	"currency" char(3) NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "expense_budget_items_store_id_key" UNIQUE("store_id","id"),
	CONSTRAINT "expense_budget_items_name" CHECK (char_length(trim("commerce"."expense_budget_items"."name")) between 1 and 80),
	CONSTRAINT "expense_budget_items_amount" CHECK ("commerce"."expense_budget_items"."amount_minor" > 0),
	CONSTRAINT "expense_budget_items_every" CHECK ("commerce"."expense_budget_items"."every" in ('month', 'year')),
	CONSTRAINT "expense_budget_items_paid_month" CHECK ("commerce"."expense_budget_items"."paid_month" is null or ("commerce"."expense_budget_items"."every" = 'year' and "commerce"."expense_budget_items"."paid_month" between 1 and 12))
);
--> statement-breakpoint
ALTER TABLE "commerce"."expense_budget_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "commerce"."bank_lines" ALTER COLUMN "book_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "commerce"."bank_lines" ALTER COLUMN "ledger_account" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "commerce"."bank_statements" ALTER COLUMN "book_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "commerce"."bank_statements" ALTER COLUMN "ledger_account" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "commerce"."expense_budget_items" ADD CONSTRAINT "expense_budget_items_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."expense_budget_items" ADD CONSTRAINT "expense_budget_items_created_by_accounts_id_fk" FOREIGN KEY ("created_by") REFERENCES "commerce"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."expense_budget_items" ADD CONSTRAINT "expense_budget_items_budget_fk" FOREIGN KEY ("store_id","year","category") REFERENCES "commerce"."expense_budgets"("store_id","year","category") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "expense_budget_items_budget_idx" ON "commerce"."expense_budget_items" USING btree ("store_id","year","category");--> statement-breakpoint
CREATE INDEX "expense_budget_items_created_by_idx" ON "commerce"."expense_budget_items" USING btree ("created_by");--> statement-breakpoint
CREATE UNIQUE INDEX "bank_lines_bookless_key" ON "commerce"."bank_lines" USING btree ("store_id","line_key") WHERE "commerce"."bank_lines"."book_id" is null;--> statement-breakpoint
ALTER TABLE "commerce"."bank_lines" ADD CONSTRAINT "bank_lines_book_account" CHECK (("commerce"."bank_lines"."book_id" is null) = ("commerce"."bank_lines"."ledger_account" is null));--> statement-breakpoint
ALTER TABLE "commerce"."bank_lines" ADD CONSTRAINT "bank_lines_bookless" CHECK ("commerce"."bank_lines"."book_id" is not null or ("commerce"."bank_lines"."entry_id" is null and "commerce"."bank_lines"."payment_ref" is null));--> statement-breakpoint
ALTER TABLE "commerce"."bank_statements" ADD CONSTRAINT "bank_statements_book_account" CHECK (("commerce"."bank_statements"."book_id" is null) = ("commerce"."bank_statements"."ledger_account" is null));