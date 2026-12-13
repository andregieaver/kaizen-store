-- Variants of a global (D967): globals of one family, which a use can switch between.
ALTER TABLE "commerce"."saved_parts" ADD COLUMN "family" uuid;
