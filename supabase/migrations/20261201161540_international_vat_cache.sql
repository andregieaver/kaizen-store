-- D926 step 2: the international market's code has no VAT of its own, so its cached standard rate is 0, what commerce.vat_rate('XI', …)
-- says; null made the daily sync's check (the cache equals the rate in force) see it as out of date.
UPDATE "commerce"."countries" SET standard_vat_rate = 0 WHERE code = 'XI' AND standard_vat_rate IS NULL;
