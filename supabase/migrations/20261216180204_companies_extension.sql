-- Company insight as a paid extension (D1031): Visiting companies (D890, which companies' networks a store's counted visits came from,
-- through Kaizena Flow's Leadfeeder connection) and Find companies (D893, companies in the public register that fit whom the owner wants to
-- reach), until now Kaizena Flow's own store's only. Its lookups cost Kaizena Flow money, so it is sold, not given: one size, unlimited, at
-- €49 a month and €39 founding (NOK ×10, a year ten months, as every extension), a member of the Everything bundle ("Every extension"),
-- and in no plan: the platform admin includes it in a plan at Platform -> Plans when they choose. It needs a store's site, where visits are
-- counted: not standalone and store-only. Every number here is the platform admin's to change at Platform -> Plans -> Extensions.
DO $$
DECLARE
  v_size uuid;
  v_currency text;
  v_rate int;
BEGIN
  INSERT INTO commerce.extensions (id, name, description, standalone, store_only, position)
  VALUES ('companies', 'Company insight', 'Which companies visit your site, how often they come back and what they look at, and companies in the public register that fit whom you want to reach.',
    false, true, coalesce((SELECT max(position) + 1 FROM commerce.extensions), 8))
  ON CONFLICT (id) DO NOTHING;

  IF NOT EXISTS (SELECT 1 FROM commerce.extension_sizes WHERE extension_id = 'companies') THEN
    INSERT INTO commerce.extension_sizes (extension_id, label, allowances, position)
    VALUES ('companies', 'Every visiting company', '{}'::jsonb, 0)
    RETURNING id INTO v_size;
    FOREACH v_currency IN ARRAY ARRAY['EUR', 'NOK'] LOOP
      v_rate := CASE v_currency WHEN 'NOK' THEN 10 ELSE 1 END;
      INSERT INTO commerce.extension_prices (size_id, currency, interval, amount_minor, founding_minor) VALUES
        (v_size, v_currency, 'month', 4900 * v_rate, 3900 * v_rate),
        (v_size, v_currency, 'year', 4900 * v_rate * 10, 3900 * v_rate * 10);
    END LOOP;
  END IF;

  INSERT INTO commerce.extension_bundle_members (bundle_id, extension_id)
  SELECT b.id, 'companies' FROM commerce.extension_bundles b WHERE b.name = 'Everything'
  ON CONFLICT DO NOTHING;
END
$$;
