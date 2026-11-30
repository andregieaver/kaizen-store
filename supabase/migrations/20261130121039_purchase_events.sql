-- Purchases in the store's own app (D923): purchase.paid and purchase.refunded, queued when an order holding one-off lines of products
-- linked to one of the store's own apps (plan_apps, D922) is paid, and when a refund of it goes through, to the endpoint of each app those
-- products are linked to (webhook_endpoints.store_app_id) and to no one else: never an owner's endpoint, a service, a workflow or an installed
-- app. A line bought on a selling plan is a subscription's, told as access (access.*), never as a purchase. Logged in commerce.events like
-- every queued event (D718). Each is built at send time for the endpoint's app (`purchaseForEndpoint()`), with the order's refunds as they are
-- then, so one not yet built is not queued twice.

-- The store's own apps the one-off lines of an order are linked to.
CREATE FUNCTION commerce.order_purchase_apps(p_store uuid, p_order uuid) RETURNS uuid[]
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  SELECT coalesce(array_agg(DISTINCT pa.app_id), '{}')
  FROM commerce.order_lines l
  JOIN commerce.product_variants v ON v.store_id = l.store_id AND v.id = l.variant_id
  JOIN commerce.plan_apps pa ON pa.store_id = l.store_id AND pa.product_id = v.product_id
  WHERE l.store_id = p_store AND l.order_id = p_order AND l.selling_plan_id IS NULL;
$$;
--> statement-breakpoint

CREATE FUNCTION commerce.queue_purchase_event(p_store uuid, p_event text, p_order uuid, p_apps uuid[]) RETURNS void
    LANGUAGE sql
    SET search_path TO ''
    AS $$
  SELECT commerce.log_event(p_store, p_event, p_order) WHERE cardinality(p_apps) > 0;
  INSERT INTO commerce.integration_deliveries (store_id, provider, event, subject_id, endpoint_id, next_attempt_at)
  SELECT e.store_id, 'webhook', p_event, p_order, e.id, now()
  FROM commerce.webhook_endpoints e
  WHERE e.store_id = p_store AND e.store_app_id = ANY (p_apps) AND e.enabled
    AND NOT EXISTS (
      SELECT 1 FROM commerce.integration_deliveries d
      WHERE d.endpoint_id = e.id AND d.subject_id = p_order AND d.event = p_event AND d.status = 'pending' AND d.payload IS NULL
    );
$$;
--> statement-breakpoint

-- Paid as the owner's order.paid is (`integration_order_events()`): at checkout, from waiting for payment. A copied order is never news.
CREATE FUNCTION commerce.order_purchase_events() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
DECLARE
  v_apps uuid[];
BEGIN
  IF NEW.copied_from IS NOT NULL OR NEW.status <> 'paid' THEN
    RETURN NULL;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status NOT IN ('pending_payment', 'authorized') THEN
    RETURN NULL;
  END IF;
  v_apps := commerce.order_purchase_apps(NEW.store_id, NEW.id);
  IF cardinality(v_apps) > 0 THEN
    PERFORM commerce.queue_purchase_event(NEW.store_id, 'purchase.paid', NEW.id, v_apps);
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint

CREATE TRIGGER orders_purchase_events AFTER INSERT OR UPDATE OF status ON commerce.orders
  FOR EACH ROW
  WHEN (NEW.status = 'paid')
  EXECUTE FUNCTION commerce.order_purchase_events();
--> statement-breakpoint

-- A refund that went through, of money or as store credit (a transfer to an exchange, a release or a void is not one).
CREATE FUNCTION commerce.refund_purchase_events() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
DECLARE
  v_order uuid;
  v_apps uuid[];
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status = 'succeeded' THEN
    RETURN NULL;
  END IF;
  SELECT p.order_id INTO v_order FROM commerce.payments p WHERE p.store_id = NEW.store_id AND p.id = NEW.payment_id;
  IF v_order IS NULL THEN
    RETURN NULL;
  END IF;
  v_apps := commerce.order_purchase_apps(NEW.store_id, v_order);
  IF cardinality(v_apps) > 0 THEN
    PERFORM commerce.queue_purchase_event(NEW.store_id, 'purchase.refunded', v_order, v_apps);
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint

CREATE TRIGGER refunds_purchase_events AFTER INSERT OR UPDATE OF status ON commerce.refunds
  FOR EACH ROW
  WHEN (NEW.status = 'succeeded' AND NEW.kind IN ('money', 'store_credit'))
  EXECUTE FUNCTION commerce.refund_purchase_events();
--> statement-breakpoint

-- The apps connected before purchases existed hear of them too (an app's endpoint lists what it is sent).
UPDATE commerce.webhook_endpoints
SET topics = topics || ARRAY['purchase.paid', 'purchase.refunded']::text[]
WHERE store_app_id IS NOT NULL AND NOT ('purchase.paid' = ANY (topics));
--> statement-breakpoint

-- Called by the triggers only, as the writer of the row (the commerce schema is not exposed through the Data API either).
REVOKE ALL ON FUNCTION commerce.order_purchase_apps(uuid, uuid) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION commerce.queue_purchase_event(uuid, text, uuid, uuid[]) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION commerce.order_purchase_events() FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION commerce.refund_purchase_events() FROM PUBLIC;
