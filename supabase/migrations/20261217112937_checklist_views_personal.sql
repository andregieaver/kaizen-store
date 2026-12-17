CREATE TABLE "commerce"."checklist_views" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"checklist_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "checklist_views_key" UNIQUE("store_id","checklist_id","account_id")
);
--> statement-breakpoint
ALTER TABLE "commerce"."checklist_views" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "commerce"."checklist_views" ADD CONSTRAINT "checklist_views_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."checklist_views" ADD CONSTRAINT "checklist_views_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "commerce"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."checklist_views" ADD CONSTRAINT "checklist_views_checklist_fk" FOREIGN KEY ("store_id","checklist_id") REFERENCES "commerce"."checklists"("store_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "checklist_views_account_idx" ON "commerce"."checklist_views" USING btree ("account_id");