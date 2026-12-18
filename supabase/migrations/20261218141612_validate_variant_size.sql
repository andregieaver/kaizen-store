-- kaizen:no-transaction
-- A variant's size (D1050): the check 20261218141557_colossal_madame_web added not valid on the hot product_variants table, validated
-- outside a transaction so writes go through meanwhile (D569). It can run again.
ALTER TABLE "commerce"."product_variants" VALIDATE CONSTRAINT "product_variants_size";
