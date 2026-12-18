-- What one unit measures (D1050): a variant's own width and height in millimetres, both or neither, and whether it comes framed, said
-- only of a unit with a size. A showroom hangs a work at this size and names it on the label. Three columns that only add, without a
-- default, so the hot product_variants table is not rewritten; the check is added not valid (D569) and
-- 20261218141612_validate_variant_size validates it.
ALTER TABLE "commerce"."product_variants" ADD COLUMN "width_mm" integer;--> statement-breakpoint
ALTER TABLE "commerce"."product_variants" ADD COLUMN "height_mm" integer;--> statement-breakpoint
ALTER TABLE "commerce"."product_variants" ADD COLUMN "framed" boolean;--> statement-breakpoint
ALTER TABLE "commerce"."product_variants" ADD CONSTRAINT "product_variants_size" CHECK (("commerce"."product_variants"."width_mm" is null) = ("commerce"."product_variants"."height_mm" is null) and ("commerce"."product_variants"."framed" is null or "commerce"."product_variants"."width_mm" is not null)
        and "commerce"."product_variants"."width_mm" between 1 and 20000 and "commerce"."product_variants"."height_mm" between 1 and 20000) NOT VALID;
