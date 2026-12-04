-- D935 step 2: the shipping's parts are part of the order's VAT treatment, fixed once the order leaves pending payment.
ALTER TABLE "commerce"."orders" VALIDATE CONSTRAINT "orders_shipping_vat_parts";--> statement-breakpoint
CREATE OR REPLACE FUNCTION commerce.orders_vat_frozen() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
BEGIN
  IF OLD.status <> 'pending_payment' AND (
       NEW.vat_kind IS DISTINCT FROM OLD.vat_kind
    OR NEW.vat_relief_minor IS DISTINCT FROM OLD.vat_relief_minor
    OR (NEW.vat_treatment IS DISTINCT FROM OLD.vat_treatment AND current_setting('commerce.anonymising', true) IS DISTINCT FROM 'on')
    OR NEW.shipping_tax_rate IS DISTINCT FROM OLD.shipping_tax_rate
    OR NEW.shipping_vat_parts IS DISTINCT FROM OLD.shipping_vat_parts
    OR NEW.vat_check_id IS DISTINCT FROM OLD.vat_check_id
  ) THEN
    RAISE EXCEPTION 'order_vat_frozen: the VAT treatment of an order is fixed once it has left pending payment'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
DROP TRIGGER orders_vat_frozen ON commerce.orders;--> statement-breakpoint
CREATE TRIGGER orders_vat_frozen BEFORE UPDATE OF vat_kind, vat_relief_minor, vat_treatment, shipping_tax_rate, shipping_vat_parts, vat_check_id ON commerce.orders FOR EACH ROW EXECUTE FUNCTION commerce.orders_vat_frozen();
