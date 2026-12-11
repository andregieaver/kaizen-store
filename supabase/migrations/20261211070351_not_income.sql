CREATE TABLE "commerce"."not_income" (
	"store_id" uuid NOT NULL,
	"bank_line_id" uuid NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "not_income_pkey" PRIMARY KEY("store_id","bank_line_id")
);
--> statement-breakpoint
ALTER TABLE "commerce"."not_income" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "commerce"."not_income" ADD CONSTRAINT "not_income_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."not_income" ADD CONSTRAINT "not_income_created_by_accounts_id_fk" FOREIGN KEY ("created_by") REFERENCES "commerce"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."not_income" ADD CONSTRAINT "not_income_bank_line_fk" FOREIGN KEY ("store_id","bank_line_id") REFERENCES "commerce"."bank_lines"("store_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "not_income_created_by_idx" ON "commerce"."not_income" USING btree ("created_by");