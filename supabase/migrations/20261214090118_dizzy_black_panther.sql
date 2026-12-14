CREATE TABLE "commerce"."page_unlocks" (
	"page_id" uuid NOT NULL,
	"store_id" uuid,
	"day" date NOT NULL,
	"unlocks" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "page_unlocks_page_id_day_pk" PRIMARY KEY("page_id","day"),
	CONSTRAINT "page_unlocks_unlocks" CHECK ("commerce"."page_unlocks"."unlocks" >= 0)
);
--> statement-breakpoint
ALTER TABLE "commerce"."page_unlocks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "commerce"."pages" ADD COLUMN "lock_keys" jsonb GENERATED ALWAYS AS (jsonb_path_query_first(published, '$.rows[*].gate.keys')) STORED;--> statement-breakpoint
ALTER TABLE "commerce"."page_unlocks" ADD CONSTRAINT "page_unlocks_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "commerce"."pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."page_unlocks" ADD CONSTRAINT "page_unlocks_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "page_unlocks_store_idx" ON "commerce"."page_unlocks" USING btree ("store_id","day");