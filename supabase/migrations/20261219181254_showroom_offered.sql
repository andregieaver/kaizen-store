-- The Showroom offered (D1063, docs/showroom.md step S3): until now in the catalogue and offered to no one (D1047). One size, every showroom
-- and every auction, at €29 a month and €19 founding (NOK ×10, a year ten months, as every extension), as Courses (D995): it costs almost
-- nothing to run (the room is drawn in the visitor's browser; an auction's few jobs run only while lots are open). A member of the Everything
-- bundle ("Every extension"), and included in Advanced and Plus. Offered from here: an account's owner can start its 14-day trial from the
-- marker in the page builder's palette or from Account -> Extensions. Every number here is the platform admin's to change at Platform ->
-- Plans -> Extensions. A platform admin who already set a price keeps it: a size that has prices is left alone.
DO $$
DECLARE
  v_size uuid;
  v_currency text;
  v_rate int;
BEGIN
  SELECT id INTO v_size FROM commerce.extension_sizes WHERE extension_id = 'showroom' ORDER BY position, created_at LIMIT 1;
  IF v_size IS NULL THEN
    INSERT INTO commerce.extension_sizes (extension_id, label, allowances, position)
    VALUES ('showroom', 'Every showroom', '{}'::jsonb, 0)
    RETURNING id INTO v_size;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM commerce.extension_prices WHERE size_id = v_size) THEN
    FOREACH v_currency IN ARRAY ARRAY['EUR', 'NOK'] LOOP
      v_rate := CASE v_currency WHEN 'NOK' THEN 10 ELSE 1 END;
      INSERT INTO commerce.extension_prices (size_id, currency, interval, amount_minor, founding_minor) VALUES
        (v_size, v_currency, 'month', 2900 * v_rate, 1900 * v_rate),
        (v_size, v_currency, 'year', 2900 * v_rate * 10, 1900 * v_rate * 10);
    END LOOP;
  END IF;

  INSERT INTO commerce.extension_bundle_members (bundle_id, extension_id)
  SELECT b.id, 'showroom' FROM commerce.extension_bundles b WHERE b.name = 'Everything'
  ON CONFLICT DO NOTHING;

  INSERT INTO commerce.plan_extension_grants (plan_id, extension_id, size_id)
  SELECT p.id, 'showroom', v_size
    FROM commerce.plans p
   WHERE p.name IN ('Advanced', 'Plus')
  ON CONFLICT DO NOTHING;

  UPDATE commerce.extensions SET active = true, updated_at = now() WHERE id = 'showroom' AND NOT active;
END
$$;
