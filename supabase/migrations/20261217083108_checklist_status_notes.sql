CREATE TABLE "commerce"."checklist_item_status_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"written_by" uuid,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "checklist_item_status_notes_body" CHECK ("commerce"."checklist_item_status_notes"."body" = btrim("commerce"."checklist_item_status_notes"."body") and char_length("commerce"."checklist_item_status_notes"."body") between 1 and 200 and "commerce"."checklist_item_status_notes"."body" !~ '[[:cntrl:]]')
);
--> statement-breakpoint
ALTER TABLE "commerce"."checklist_item_status_notes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "commerce"."checklist_items" ADD COLUMN "status_note" text;--> statement-breakpoint
ALTER TABLE "commerce"."checklist_items" ADD COLUMN "status_note_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "commerce"."checklist_item_status_notes" ADD CONSTRAINT "checklist_item_status_notes_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."checklist_item_status_notes" ADD CONSTRAINT "checklist_item_status_notes_written_by_accounts_id_fk" FOREIGN KEY ("written_by") REFERENCES "commerce"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."checklist_item_status_notes" ADD CONSTRAINT "checklist_item_status_notes_item_fk" FOREIGN KEY ("store_id","item_id") REFERENCES "commerce"."checklist_items"("store_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "checklist_item_status_notes_item_idx" ON "commerce"."checklist_item_status_notes" USING btree ("store_id","item_id","created_at");--> statement-breakpoint
CREATE INDEX "checklist_item_status_notes_written_by_idx" ON "commerce"."checklist_item_status_notes" USING btree ("written_by");