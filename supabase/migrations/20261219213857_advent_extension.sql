-- The Christmas calendar as a paid extension (D1065, asked by the owner on 19 December 2026): the page component of D928, 24 doors that each
-- open one of the store's products, a door a day. Store-only (it sells the store's products) and not sold on its own: a component of the
-- store's pages, as the Showroom is. One size, every calendar, at €19 a month and €12 founding (NOK ×10, a year ten months, as every
-- extension); a member of the Everything bundle and included in Advanced and Plus. Every number is the platform admin's to change at
-- Platform -> Plans -> Extensions.
--
-- Calendars already made keep opening: each account with a calendar on a page of one of its stores (published or a draft) gets the
-- extension's trial until 31 January 2027, past this Christmas, with the usual 14 days of grace after; an account of Kaizena Flow's own or
-- a complimentary one has every extension already.
DO $$
DECLARE
  v_size uuid;
  v_currency text;
  v_rate int;
BEGIN
  INSERT INTO commerce.extensions (id, name, description, standalone, store_only, position, active)
  VALUES ('advent', 'Christmas calendar', 'A Christmas calendar on your site: a door a day opens one of your products, at a day price if you like.',
    false, true, coalesce((SELECT max(position) + 1 FROM commerce.extensions), 10), false)
  ON CONFLICT (id) DO NOTHING;

  SELECT id INTO v_size FROM commerce.extension_sizes WHERE extension_id = 'advent' ORDER BY position, created_at LIMIT 1;
  IF v_size IS NULL THEN
    INSERT INTO commerce.extension_sizes (extension_id, label, allowances, position)
    VALUES ('advent', 'Every calendar', '{}'::jsonb, 0)
    RETURNING id INTO v_size;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM commerce.extension_prices WHERE size_id = v_size) THEN
    FOREACH v_currency IN ARRAY ARRAY['EUR', 'NOK'] LOOP
      v_rate := CASE v_currency WHEN 'NOK' THEN 10 ELSE 1 END;
      INSERT INTO commerce.extension_prices (size_id, currency, interval, amount_minor, founding_minor) VALUES
        (v_size, v_currency, 'month', 1900 * v_rate, 1200 * v_rate),
        (v_size, v_currency, 'year', 1900 * v_rate * 10, 1200 * v_rate * 10);
    END LOOP;
  END IF;

  INSERT INTO commerce.extension_bundle_members (bundle_id, extension_id)
  SELECT b.id, 'advent' FROM commerce.extension_bundles b WHERE b.name = 'Everything'
  ON CONFLICT DO NOTHING;

  INSERT INTO commerce.plan_extension_grants (plan_id, extension_id, size_id)
  SELECT p.id, 'advent', v_size FROM commerce.plans p WHERE p.name IN ('Advanced', 'Plus')
  ON CONFLICT DO NOTHING;

  -- The calendars already made: their accounts' trial, until after this Christmas.
  INSERT INTO commerce.organisation_extensions (organisation_id, extension_id, source, size_id, trial_ends_at, grace_ends_at)
  SELECT DISTINCT s.organisation_id, 'advent', 'trial', v_size, timestamptz '2027-01-31 23:59:59+01', timestamptz '2027-02-14 23:59:59+01'
    FROM commerce.pages p
    JOIN commerce.stores s ON s.id = p.store_id
    JOIN commerce.organisations o ON o.id = s.organisation_id
   WHERE NOT o.platform
     AND NOT commerce.organisation_complimentary(o.id)
     AND (coalesce(jsonb_path_exists(p.published, '$.** ? (@.type == "advent")'), false)
       OR coalesce(jsonb_path_exists(p.draft, '$.** ? (@.type == "advent")'), false))
  ON CONFLICT (organisation_id, extension_id) DO NOTHING;

  UPDATE commerce.extensions SET active = true, updated_at = now() WHERE id = 'advent' AND NOT active;
END
$$;
