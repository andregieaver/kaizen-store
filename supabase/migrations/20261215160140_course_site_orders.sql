-- Selling courses from a workspace's course site (D1008, docs/courses.md step C4.2): a workspace has no online shop, so an order of its was
-- refused (orders.shop_off). A workspace whose Courses feature is on takes one now. Its cart offers only its courses' passes (D998,
-- `offeredTo` in src/server/product-conditions.ts), so no trigger on the order's lines is added. A store keeps the shop's rule.
CREATE OR REPLACE FUNCTION commerce.orders_store_open() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
BEGIN
  -- A store template (D175) takes no order of any kind, not even a copied one: it is a preview.
  IF EXISTS (SELECT 1 FROM commerce.stores s WHERE s.id = NEW.store_id AND s.starter) THEN
    RAISE EXCEPTION 'orders.store_starter: a store template takes no orders' USING ERRCODE = 'check_violation';
  END IF;
  -- A sandbox (D457) takes no order of any kind either: it is a visitor's try of the builder.
  IF EXISTS (SELECT 1 FROM commerce.stores s WHERE s.id = NEW.store_id AND s.sandbox) THEN
    RAISE EXCEPTION 'orders.store_sandbox: a sandbox takes no orders' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.copied_from IS NOT NULL THEN
    RETURN NEW;
  END IF;
  IF NOT commerce.store_is_active(NEW.store_id) THEN
    RAISE EXCEPTION 'orders.store_not_open: the store is not open for sale' USING ERRCODE = 'check_violation';
  END IF;
  -- A website (D178 step 5: the online shop off) sells nothing; a workspace sells its courses on its course site (D1008).
  IF NOT commerce.feature_on(NEW.store_id, 'shop')
     AND NOT (commerce.feature_on(NEW.store_id, 'courses') AND EXISTS (SELECT 1 FROM commerce.stores s WHERE s.id = NEW.store_id AND s.workspace)) THEN
    RAISE EXCEPTION 'orders.shop_off: the store''s online shop is switched off' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
