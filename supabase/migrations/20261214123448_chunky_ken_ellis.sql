-- A product can be a pass (D981): one locked page or article bought once, made by the page's lock and sold only from its gate, never on a
-- page or in a list of its own; it is digital content bought once from the store itself (`products_pass`, a row check rather than a
-- trigger on this hot table). Both checks are added not valid on the hot products table (D569); 20261214123456_pass_product_rules
-- validates them.
ALTER TABLE "commerce"."products" DROP CONSTRAINT "products_kind";--> statement-breakpoint
ALTER TABLE "commerce"."products" ADD CONSTRAINT "products_pass" CHECK ("commerce"."products"."kind" <> 'pass' or ("commerce"."products"."delivery" = 'digital' and not "commerce"."products"."subscription_only" and "commerce"."products"."host_id" is null)) NOT VALID;--> statement-breakpoint
ALTER TABLE "commerce"."products" ADD CONSTRAINT "products_kind" CHECK ("commerce"."products"."kind" in ('goods', 'appointment', 'stay', 'rental', 'gift_card', 'bundle', 'plan', 'pass')) NOT VALID;
