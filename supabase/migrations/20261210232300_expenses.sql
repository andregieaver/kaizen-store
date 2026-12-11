CREATE TABLE "commerce"."expense_budgets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"year" integer NOT NULL,
	"category" text NOT NULL,
	"months" bigint[] NOT NULL,
	"currency" char(3) NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "expense_budgets_key" UNIQUE("store_id","year","category"),
	CONSTRAINT "expense_budgets_year" CHECK ("commerce"."expense_budgets"."year" between 2000 and 2100),
	CONSTRAINT "expense_budgets_category" CHECK ("commerce"."expense_budgets"."category" ~ '^[a-z_]{2,30}$' and "commerce"."expense_budgets"."category" <> 'not_expense'),
	CONSTRAINT "expense_budgets_months" CHECK (cardinality("commerce"."expense_budgets"."months") = 12 and array_position("commerce"."expense_budgets"."months", null) is null and 0 <= all("commerce"."expense_budgets"."months"))
);
--> statement-breakpoint
ALTER TABLE "commerce"."expense_budgets" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "commerce"."expense_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"match_text" text NOT NULL,
	"category" text NOT NULL,
	"by" text DEFAULT 'owner' NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "expense_rules_words" UNIQUE("store_id","match_text"),
	CONSTRAINT "expense_rules_match_text" CHECK (char_length(trim("commerce"."expense_rules"."match_text")) between 3 and 60 and "commerce"."expense_rules"."match_text" = lower("commerce"."expense_rules"."match_text")),
	CONSTRAINT "expense_rules_category" CHECK ("commerce"."expense_rules"."category" ~ '^[a-z_]{2,30}$'),
	CONSTRAINT "expense_rules_by" CHECK ("commerce"."expense_rules"."by" in ('owner', 'ai'))
);
--> statement-breakpoint
ALTER TABLE "commerce"."expense_rules" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "commerce"."expenses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"spent_on" date NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" char(3) NOT NULL,
	"category" text NOT NULL,
	"payee" text NOT NULL,
	"note" text,
	"bank_line_id" uuid,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "expenses_store_id_key" UNIQUE("store_id","id"),
	CONSTRAINT "expenses_bank_line_once" UNIQUE("store_id","bank_line_id"),
	CONSTRAINT "expenses_amount" CHECK ("commerce"."expenses"."amount_minor" > 0),
	CONSTRAINT "expenses_category" CHECK ("commerce"."expenses"."category" ~ '^[a-z_]{2,30}$'),
	CONSTRAINT "expenses_payee" CHECK (char_length(trim("commerce"."expenses"."payee")) between 1 and 80),
	CONSTRAINT "expenses_note" CHECK ("commerce"."expenses"."note" is null or char_length("commerce"."expenses"."note") between 1 and 500)
);
--> statement-breakpoint
ALTER TABLE "commerce"."expenses" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "commerce"."expense_budgets" ADD CONSTRAINT "expense_budgets_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."expense_budgets" ADD CONSTRAINT "expense_budgets_created_by_accounts_id_fk" FOREIGN KEY ("created_by") REFERENCES "commerce"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."expense_rules" ADD CONSTRAINT "expense_rules_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."expense_rules" ADD CONSTRAINT "expense_rules_created_by_accounts_id_fk" FOREIGN KEY ("created_by") REFERENCES "commerce"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."expenses" ADD CONSTRAINT "expenses_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."expenses" ADD CONSTRAINT "expenses_created_by_accounts_id_fk" FOREIGN KEY ("created_by") REFERENCES "commerce"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."expenses" ADD CONSTRAINT "expenses_bank_line_fk" FOREIGN KEY ("store_id","bank_line_id") REFERENCES "commerce"."bank_lines"("store_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "expense_budgets_created_by_idx" ON "commerce"."expense_budgets" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "expense_rules_created_by_idx" ON "commerce"."expense_rules" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "expenses_store_day_idx" ON "commerce"."expenses" USING btree ("store_id","spent_on");--> statement-breakpoint
CREATE INDEX "expenses_created_by_idx" ON "commerce"."expenses" USING btree ("created_by");