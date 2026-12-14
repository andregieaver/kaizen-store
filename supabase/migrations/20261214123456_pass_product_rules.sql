-- kaizen:no-transaction
-- What a pass is (D981): its kind and its row check (`products_pass`: digital content, bought once, from the store itself), validated outside
-- a transaction so writes go through meanwhile (D569), and a pass needs no picture to be on sale (assert_product_publishable(), as
-- 20261127132028_plan_product_rules has it but for that one test). Its one digital variant is its writer's (`src/server/page-pass.ts`), the
-- only one: the product editor, imports, the bulk editor and the Admin API never reach a pass. Each statement can run again.
ALTER TABLE "commerce"."products" VALIDATE CONSTRAINT "products_kind";
--> statement-breakpoint
ALTER TABLE "commerce"."products" VALIDATE CONSTRAINT "products_pass";
--> statement-breakpoint
CREATE OR REPLACE FUNCTION commerce.assert_product_publishable() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
DECLARE
  v_manufacturer_country char(2);
  v_responsible_country char(2);
  v_areas text[];
  v_area text;
BEGIN
  IF NEW.status <> 'active' THEN
    RETURN NEW;
  END IF;

  -- GPSR covers physical goods: a product sold only as downloads needs no
  -- manufacturer or responsible person (D24).
  IF NOT EXISTS (
    SELECT 1 FROM commerce.product_variants
     WHERE product_id = NEW.id AND active AND delivery = 'physical'
  ) THEN
    v_manufacturer_country := NULL;
  ELSIF NEW.manufacturer_id IS NULL THEN
    RAISE EXCEPTION 'product % cannot be active without a manufacturer', NEW.handle
      USING ERRCODE = 'check_violation';
  ELSE
    SELECT country INTO v_manufacturer_country
      FROM commerce.economic_operators
     WHERE store_id = NEW.store_id AND id = NEW.manufacturer_id;
  END IF;

  -- A responsible person established in each area the store's destinations ask for (D452).
  IF v_manufacturer_country IS NOT NULL THEN
    v_areas := commerce.responsible_person_areas(NEW.store_id, v_manufacturer_country);
    IF cardinality(v_areas) > 0 THEN
      SELECT country INTO v_responsible_country
        FROM commerce.economic_operators
       WHERE store_id = NEW.store_id AND id = NEW.responsible_person_id;
      FOREACH v_area IN ARRAY v_areas LOOP
        IF NOT commerce.is_established_in(v_area, v_responsible_country) THEN
          IF v_area = 'eu' THEN
            RAISE EXCEPTION 'product % has a manufacturer outside the EU and needs an EU responsible person', NEW.handle
              USING ERRCODE = 'check_violation';
          ELSE
            RAISE EXCEPTION 'product % has a manufacturer outside the EEA and needs an EEA responsible person', NEW.handle
              USING ERRCODE = 'check_violation';
          END IF;
        END IF;
      END LOOP;
    END IF;
  END IF;

  -- A plan (D912) has no page of its own and its pricing table shows no picture; a pass (D981) is shown only by its page's gate.
  IF NEW.kind NOT IN ('plan', 'pass') AND NOT EXISTS (SELECT 1 FROM commerce.product_media WHERE product_id = NEW.id) THEN
    RAISE EXCEPTION 'product % cannot be active without a picture', NEW.handle
      USING ERRCODE = 'check_violation';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM commerce.product_translations
     WHERE product_id = NEW.id AND btrim(title) <> ''
  ) THEN
    RAISE EXCEPTION 'product % cannot be active without a title', NEW.handle
      USING ERRCODE = 'check_violation';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM commerce.product_variants
     WHERE product_id = NEW.id AND active
  ) THEN
    RAISE EXCEPTION 'product % cannot be active without an active variant', NEW.handle
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;
