-- D926 step 2: the checks added not valid on the hot tables carts and orders in the file before are validated (D569).
ALTER TABLE "commerce"."carts" VALIDATE CONSTRAINT "carts_vat_country_real";--> statement-breakpoint
ALTER TABLE "commerce"."orders" VALIDATE CONSTRAINT "orders_vat_country_real";--> statement-breakpoint
ALTER TABLE "commerce"."orders" VALIDATE CONSTRAINT "orders_international_vat_country";
