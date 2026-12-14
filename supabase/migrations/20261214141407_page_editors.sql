CREATE TABLE "commerce"."page_editors" (
	"page_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "page_editors_page_id_account_id_pk" PRIMARY KEY("page_id","account_id")
);
--> statement-breakpoint
ALTER TABLE "commerce"."page_editors" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "commerce"."page_editors" ADD CONSTRAINT "page_editors_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "commerce"."pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."page_editors" ADD CONSTRAINT "page_editors_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "commerce"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "page_editors_account_idx" ON "commerce"."page_editors" USING btree ("account_id");