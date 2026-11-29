-- Access in the store's own app (D922, D912 step 2): access.granted, access.changed and access.ended, queued as a subscription's access
-- changes, to the endpoint of each of the store's own apps its plan is linked to (plan_apps, webhook_endpoints.store_app_id) and to no one
-- else: never an owner's endpoint, a service, a workflow or an installed app. Logged in commerce.events like every queued event (D718).
-- Access is the subscription's state, read the same way as `accessOf()` (src/lib/access.ts): active gives it, anything else does not.
--
-- * subscriptions_access (after update, only when what access is read from changes): granted when it becomes active, ended when it stops
--   being active, changed while it stays active and its period, end, billing period, email or the app's reference changes, and changed
--   when it moves between two states without access (a payment due that then ends), never from pending (a checkout left unpaid).
-- * subscriptions_access_insert: granted for a subscription written active (none is today: checkout writes it pending).
-- * subscription_lines_access (after a line's variant changes, D921's plan change, while the subscription is active): changed for the apps
--   of both the old plan and the new, granted for the new plan's apps only, ended for the old plan's only.
--
-- A delivery not yet built is not queued twice for the same event (the line's and the subscription's update in one plan change are one), and
-- no access.changed is queued behind any access event not yet built: that one is built with the access as it is when sent.

CREATE FUNCTION commerce.queue_access_event(p_store uuid, p_event text, p_subscription uuid, p_apps uuid[]) RETURNS void
    LANGUAGE sql
    SET search_path TO ''
    AS $$
  SELECT commerce.log_event(p_store, p_event, p_subscription) WHERE cardinality(p_apps) > 0;
  INSERT INTO commerce.integration_deliveries (store_id, provider, event, subject_id, endpoint_id, next_attempt_at)
  SELECT e.store_id, 'webhook', p_event, p_subscription, e.id, now()
  FROM commerce.webhook_endpoints e
  WHERE e.store_id = p_store AND e.store_app_id = ANY (p_apps) AND e.enabled
    AND NOT EXISTS (
      SELECT 1 FROM commerce.integration_deliveries d
      WHERE d.endpoint_id = e.id AND d.subject_id = p_subscription AND d.status = 'pending' AND d.payload IS NULL
        AND (d.event = p_event OR (p_event = 'access.changed' AND d.event IN ('access.granted', 'access.changed', 'access.ended')))
    );
$$;
--> statement-breakpoint

-- The store's own apps a variant's plan is linked to.
CREATE FUNCTION commerce.variant_apps(p_store uuid, p_variant uuid) RETURNS uuid[]
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  SELECT coalesce(array_agg(DISTINCT pa.app_id), '{}')
  FROM commerce.product_variants v
  JOIN commerce.plan_apps pa ON pa.store_id = v.store_id AND pa.product_id = v.product_id
  WHERE v.store_id = p_store AND v.id = p_variant;
$$;
--> statement-breakpoint

-- The store's own apps a subscription's plan is linked to.
CREATE FUNCTION commerce.subscription_apps(p_store uuid, p_subscription uuid) RETURNS uuid[]
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  SELECT coalesce(array_agg(DISTINCT pa.app_id), '{}')
  FROM commerce.subscription_lines l
  JOIN commerce.product_variants v ON v.store_id = l.store_id AND v.id = l.variant_id
  JOIN commerce.plan_apps pa ON pa.store_id = l.store_id AND pa.product_id = v.product_id
  WHERE l.store_id = p_store AND l.subscription_id = p_subscription;
$$;
--> statement-breakpoint

CREATE FUNCTION commerce.subscription_access() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
DECLARE
  v_event text;
  v_apps uuid[];
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_event := CASE WHEN NEW.status = 'active' THEN 'access.granted' END;
  ELSIF NEW.status = 'active' AND OLD.status <> 'active' THEN
    v_event := 'access.granted';
  ELSIF OLD.status = 'active' AND NEW.status <> 'active' THEN
    v_event := 'access.ended';
  ELSIF NEW.status = 'active' THEN
    v_event := 'access.changed';
  ELSIF OLD.status <> 'pending' AND NEW.status <> OLD.status THEN
    v_event := 'access.changed';
  END IF;
  IF v_event IS NULL THEN
    RETURN NULL;
  END IF;
  v_apps := commerce.subscription_apps(NEW.store_id, NEW.id);
  IF cardinality(v_apps) > 0 THEN
    PERFORM commerce.queue_access_event(NEW.store_id, v_event, NEW.id, v_apps);
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint

CREATE TRIGGER subscriptions_access AFTER UPDATE ON commerce.subscriptions
  FOR EACH ROW
  WHEN ((OLD.status, OLD.current_period_end, OLD.cancel_at_period_end, OLD.cancel_at, OLD.interval, OLD.interval_count, OLD.email, OLD.app_ref)
    IS DISTINCT FROM (NEW.status, NEW.current_period_end, NEW.cancel_at_period_end, NEW.cancel_at, NEW.interval, NEW.interval_count, NEW.email, NEW.app_ref))
  EXECUTE FUNCTION commerce.subscription_access();
--> statement-breakpoint

CREATE TRIGGER subscriptions_access_insert AFTER INSERT ON commerce.subscriptions
  FOR EACH ROW
  WHEN (NEW.status = 'active')
  EXECUTE FUNCTION commerce.subscription_access();
--> statement-breakpoint

CREATE FUNCTION commerce.subscription_line_access() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
DECLARE
  v_old uuid[];
  v_new uuid[];
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM commerce.subscriptions s WHERE s.store_id = NEW.store_id AND s.id = NEW.subscription_id AND s.status = 'active'
  ) THEN
    RETURN NULL;
  END IF;
  v_old := commerce.variant_apps(OLD.store_id, OLD.variant_id);
  v_new := commerce.variant_apps(NEW.store_id, NEW.variant_id);
  PERFORM commerce.queue_access_event(NEW.store_id, 'access.changed', NEW.subscription_id, ARRAY(SELECT unnest(v_new) INTERSECT SELECT unnest(v_old)));
  PERFORM commerce.queue_access_event(NEW.store_id, 'access.granted', NEW.subscription_id, ARRAY(SELECT unnest(v_new) EXCEPT SELECT unnest(v_old)));
  PERFORM commerce.queue_access_event(NEW.store_id, 'access.ended', NEW.subscription_id, ARRAY(SELECT unnest(v_old) EXCEPT SELECT unnest(v_new)));
  RETURN NULL;
END;
$$;
--> statement-breakpoint

CREATE TRIGGER subscription_lines_access AFTER UPDATE OF variant_id ON commerce.subscription_lines
  FOR EACH ROW
  WHEN (OLD.variant_id IS DISTINCT FROM NEW.variant_id)
  EXECUTE FUNCTION commerce.subscription_line_access();
--> statement-breakpoint

-- Called by the triggers only, as the writer of the row (the commerce schema is not exposed through the Data API either).
REVOKE ALL ON FUNCTION commerce.queue_access_event(uuid, text, uuid, uuid[]) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION commerce.variant_apps(uuid, uuid) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION commerce.subscription_apps(uuid, uuid) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION commerce.subscription_access() FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION commerce.subscription_line_access() FROM PUBLIC;
