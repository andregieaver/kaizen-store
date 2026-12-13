CREATE TABLE "commerce"."page_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid,
	"page_id" uuid NOT NULL,
	"block_id" text,
	"body" text NOT NULL,
	"author_id" uuid,
	"guest_name" text,
	"link_id" uuid,
	"resolved_at" timestamp with time zone,
	"resolved_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "page_comments_body" CHECK (length(btrim("commerce"."page_comments"."body")) between 1 and 2000),
	CONSTRAINT "page_comments_block" CHECK ("commerce"."page_comments"."block_id" is null or "commerce"."page_comments"."block_id" ~ '^[A-Za-z0-9_-]{1,64}$'),
	CONSTRAINT "page_comments_guest" CHECK ("commerce"."page_comments"."guest_name" is null or length(btrim("commerce"."page_comments"."guest_name")) between 1 and 80),
	CONSTRAINT "page_comments_who" CHECK ("commerce"."page_comments"."guest_name" is null or "commerce"."page_comments"."author_id" is null),
	CONSTRAINT "page_comments_resolved" CHECK ("commerce"."page_comments"."resolved_at" is not null or "commerce"."page_comments"."resolved_by" is null)
);
--> statement-breakpoint
ALTER TABLE "commerce"."page_comments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "commerce"."page_comments" ADD CONSTRAINT "page_comments_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "commerce"."stores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."page_comments" ADD CONSTRAINT "page_comments_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "commerce"."pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."page_comments" ADD CONSTRAINT "page_comments_author_id_accounts_id_fk" FOREIGN KEY ("author_id") REFERENCES "commerce"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."page_comments" ADD CONSTRAINT "page_comments_link_id_preview_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "commerce"."preview_links"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."page_comments" ADD CONSTRAINT "page_comments_resolved_by_accounts_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "commerce"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "page_comments_page_idx" ON "commerce"."page_comments" USING btree ("page_id","created_at");--> statement-breakpoint
CREATE INDEX "page_comments_store_idx" ON "commerce"."page_comments" USING btree ("store_id");--> statement-breakpoint
CREATE INDEX "page_comments_author_idx" ON "commerce"."page_comments" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "page_comments_link_idx" ON "commerce"."page_comments" USING btree ("link_id");--> statement-breakpoint
CREATE INDEX "page_comments_resolved_by_idx" ON "commerce"."page_comments" USING btree ("resolved_by");