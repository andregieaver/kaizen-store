-- The country whose VAT a cart, an order or a subscription carries (D926 step 1): null is the market's own country. The foreign keys
-- on the hot tables carts and orders are added not valid (D569) and validated in the next file.
ALTER TABLE "commerce"."carts" ADD COLUMN "vat_country" char(2);--> statement-breakpoint
ALTER TABLE "commerce"."orders" ADD COLUMN "vat_country" char(2);--> statement-breakpoint
ALTER TABLE "commerce"."subscriptions" ADD COLUMN "vat_country" char(2);--> statement-breakpoint
ALTER TABLE "commerce"."carts" ADD CONSTRAINT "carts_vat_country_countries_code_fk" FOREIGN KEY ("vat_country") REFERENCES "commerce"."countries"("code") ON DELETE no action ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "commerce"."orders" ADD CONSTRAINT "orders_vat_country_countries_code_fk" FOREIGN KEY ("vat_country") REFERENCES "commerce"."countries"("code") ON DELETE no action ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "commerce"."subscriptions" ADD CONSTRAINT "subscriptions_vat_country_countries_code_fk" FOREIGN KEY ("vat_country") REFERENCES "commerce"."countries"("code") ON DELETE no action ON UPDATE no action;