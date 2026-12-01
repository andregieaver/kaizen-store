-- The international market (D926 step 2): `XI`, a code ISO 3166 leaves to users and gives no country, in commerce.countries only so that a
-- store's market can name it (markets_code_fkey). It has no VAT rates (vat_rate() is 0 for it) and no EU or EEA membership. Every column
-- that names a real country refuses it, and an order or a subscription in it names the country whose VAT it carries. The checks on the
-- hot tables carts and orders are added not valid (D569) and validated in the next file.
INSERT INTO "commerce"."countries" (code, name, currency, default_locale, locales, in_eu, standard_vat_rate, time_zone)
VALUES ('XI', 'International', 'EUR', 'en-GB', '{en-GB}', false, null, 'UTC')
ON CONFLICT (code) DO NOTHING;--> statement-breakpoint
ALTER TABLE "commerce"."carts" ADD CONSTRAINT "carts_vat_country_real" CHECK ("commerce"."carts"."vat_country" is distinct from 'XI') NOT VALID;--> statement-breakpoint
ALTER TABLE "commerce"."orders" ADD CONSTRAINT "orders_vat_country_real" CHECK ("commerce"."orders"."vat_country" is distinct from 'XI') NOT VALID;--> statement-breakpoint
ALTER TABLE "commerce"."orders" ADD CONSTRAINT "orders_international_vat_country" CHECK ("commerce"."orders"."market_code" <> 'XI' or "commerce"."orders"."vat_country" is not null) NOT VALID;--> statement-breakpoint
ALTER TABLE "commerce"."retention_rules" ADD CONSTRAINT "retention_rules_country_real" CHECK ("commerce"."retention_rules"."country" is distinct from 'XI');--> statement-breakpoint
ALTER TABLE "commerce"."shipping_vat_rules" ADD CONSTRAINT "shipping_vat_rules_country_real" CHECK ("commerce"."shipping_vat_rules"."country_code" is distinct from 'XI');--> statement-breakpoint
ALTER TABLE "commerce"."store_tax_profile" ADD CONSTRAINT "store_tax_profile_oss_member_state_real" CHECK ("commerce"."store_tax_profile"."oss_member_state" is distinct from 'XI');--> statement-breakpoint
ALTER TABLE "commerce"."store_tax_profile" ADD CONSTRAINT "store_tax_profile_dispatch_country_real" CHECK ("commerce"."store_tax_profile"."dispatch_country" is distinct from 'XI');--> statement-breakpoint
ALTER TABLE "commerce"."stores" ADD CONSTRAINT "stores_country_real" CHECK ("commerce"."stores"."country" is distinct from 'XI');--> statement-breakpoint
ALTER TABLE "commerce"."subscriptions" ADD CONSTRAINT "subscriptions_vat_country_real" CHECK ("commerce"."subscriptions"."vat_country" is distinct from 'XI');--> statement-breakpoint
ALTER TABLE "commerce"."subscriptions" ADD CONSTRAINT "subscriptions_international_vat_country" CHECK ("commerce"."subscriptions"."market_code" <> 'XI' or "commerce"."subscriptions"."vat_country" is not null);--> statement-breakpoint
ALTER TABLE "commerce"."vat_rates" ADD CONSTRAINT "vat_rates_country_real" CHECK ("commerce"."vat_rates"."country_code" is distinct from 'XI');--> statement-breakpoint
ALTER TABLE "commerce"."work_clients" ADD CONSTRAINT "work_clients_country_real" CHECK ("commerce"."work_clients"."country" is distinct from 'XI');