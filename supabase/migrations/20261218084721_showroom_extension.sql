-- Showroom as a paid extension (D1047): a store's products hung as works in a 3D gallery room on its site, each with a wall label that
-- sells it. A component of the store's own pages, so not standalone, and store-only: Kaizena Flow sells plans, not goods, and has nothing
-- of its own to hang. It arrives switched off and without a price: what it costs, which plans include it and whether it joins a bundle are
-- the platform admin's to set at Platform -> Plans -> Extensions, where typing a price and ticking Offered puts it on sale. Until then no
-- account is offered it; a complimentary account (D1046) has it as it has every extension.
DO $$
BEGIN
  INSERT INTO commerce.extensions (id, name, description, standalone, store_only, position, active)
  VALUES ('showroom', 'Showroom', 'Hang your products in a 3D gallery room on your site: visitors walk from work to work, read each one''s title and price on the wall beside it, and buy from there.',
    false, true, coalesce((SELECT max(position) + 1 FROM commerce.extensions), 9), false)
  ON CONFLICT (id) DO NOTHING;

  IF NOT EXISTS (SELECT 1 FROM commerce.extension_sizes WHERE extension_id = 'showroom') THEN
    INSERT INTO commerce.extension_sizes (extension_id, label, allowances, position)
    VALUES ('showroom', 'Every showroom', '{}'::jsonb, 0);
  END IF;
END
$$;
