-- D1046: an account an owner of the platform owns (accounts.platform_admin) is complimentary. Its stores need no plan and no subscription:
-- each is on the largest plan offered (its limits and its fee), never on a trial that ends, and its account has every extension at its
-- largest size, never billed. Kaizena Flow's own account (organisations.platform) is not one: it already has every extension and is never
-- billed. Nothing is written: the rule follows the platform's owners as they are, so it begins and ends with the role.

-- Whether an account is complimentary: one of its owners is an owner of the platform. The account's own row first, so Kaizena Flow's
-- (whose stores every page frame of the demo store reads) never reads its members; each owner's account by its key.
CREATE OR REPLACE FUNCTION commerce.organisation_complimentary(p_organisation uuid) RETURNS boolean
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  SELECT coalesce((
    SELECT CASE WHEN o.platform THEN false ELSE EXISTS (
             SELECT 1
               FROM commerce.organisation_members m
              WHERE m.organisation_id = o.id AND m.role = 'owner'
                AND (SELECT a.platform_admin FROM commerce.accounts a WHERE a.id = m.account_id)
           ) END
      FROM commerce.organisations o
     WHERE o.id = p_organisation
  ), false);
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION commerce.organisation_complimentary(p_organisation uuid) FROM PUBLIC;
--> statement-breakpoint

-- commerce.store_plans as before, and a complimentary account's stores on the largest plan offered (the active plan last on the plans
-- page: plans.position, lowest tier first): active, with no price, mode, subscription, period, discount or trial, so nothing counts it as
-- paid and nothing bills it. Its account's billing row is kept as it is, unread here. The account's test is
-- commerce.organisation_complimentary()'s, written out so the planner reads it with the rest; the column complimentary comes last.
CREATE OR REPLACE VIEW commerce.store_plans WITH (security_invoker = true) AS
SELECT s.id AS store_id,
       s.organisation_id,
       (o.organisation_id IS NOT NULL) AS by_account,
       CASE WHEN c.complimentary THEN c.plan_id WHEN o.organisation_id IS NOT NULL THEN o.plan_id ELSE b.plan_id END AS plan_id,
       CASE WHEN c.complimentary THEN NULL WHEN o.organisation_id IS NOT NULL THEN o.price_id ELSE b.price_id END AS price_id,
       CASE WHEN c.complimentary THEN NULL WHEN o.organisation_id IS NOT NULL THEN o.mode ELSE b.mode END AS mode,
       CASE WHEN c.complimentary THEN NULL WHEN o.organisation_id IS NOT NULL THEN o.subscription_id ELSE b.subscription_id END AS subscription_id,
       CASE WHEN c.complimentary THEN 'active' WHEN o.organisation_id IS NOT NULL THEN o.status ELSE b.status END AS status,
       CASE WHEN c.complimentary THEN NULL WHEN o.organisation_id IS NOT NULL THEN o.current_period_end ELSE b.current_period_end END AS current_period_end,
       CASE WHEN c.complimentary THEN false WHEN o.organisation_id IS NOT NULL THEN o.cancel_at_period_end ELSE coalesce(b.cancel_at_period_end, false) END AS cancel_at_period_end,
       CASE WHEN c.complimentary THEN NULL WHEN o.organisation_id IS NOT NULL THEN o.platform_discount_id ELSE b.platform_discount_id END AS platform_discount_id,
       CASE WHEN c.complimentary THEN NULL WHEN o.organisation_id IS NOT NULL THEN o.discount_applied_at ELSE b.discount_applied_at END AS discount_applied_at,
       CASE WHEN c.complimentary THEN NULL WHEN o.organisation_id IS NOT NULL THEN o.trial_ends_at ELSE b.trial_ends_at END AS trial_ends_at,
       coalesce(b.sale_fee_bps_override, o.sale_fee_bps_override) AS sale_fee_bps_override,
       b.trial_paused_at,
       CASE WHEN o.organisation_id IS NOT NULL THEN o.updated_at ELSE b.updated_at END AS updated_at,
       coalesce(c.complimentary, false) AS complimentary
  FROM commerce.stores s
  LEFT JOIN commerce.organisation_billing o ON o.organisation_id = s.organisation_id
  LEFT JOIN commerce.store_billing b ON b.store_id = s.id
  LEFT JOIN LATERAL (
    SELECT true AS complimentary,
           (SELECT p.id FROM commerce.plans p WHERE p.active ORDER BY p.position DESC, p.created_at, p.id LIMIT 1) AS plan_id
     WHERE EXISTS (
       SELECT 1
         FROM commerce.organisation_members m
         JOIN commerce.accounts a ON a.id = m.account_id AND a.platform_admin
         JOIN commerce.organisations og ON og.id = m.organisation_id AND NOT og.platform
        WHERE m.organisation_id = s.organisation_id AND m.role = 'owner'
     )
  ) c ON true;
--> statement-breakpoint
REVOKE ALL ON commerce.store_plans FROM PUBLIC;
--> statement-breakpoint

-- An account's facts as before, and whether it is complimentary (extensionState(): every extension, active).
CREATE OR REPLACE FUNCTION commerce.organisation_extension_facts(p_organisation uuid) RETURNS jsonb
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  SELECT jsonb_build_object(
    'platform', coalesce((SELECT o.platform FROM commerce.organisations o WHERE o.id = p_organisation), false),
    'complimentary', commerce.organisation_complimentary(p_organisation),
    'launchedAt', (SELECT ps.extensions_launched_at FROM commerce.platform_settings ps),
    'included', coalesce((
      SELECT jsonb_agg(DISTINCT x.extension_id) FROM (
        SELECT g.extension_id
          FROM commerce.organisation_billing ob
          JOIN commerce.plan_extension_grants g ON g.plan_id = ob.plan_id
         WHERE ob.organisation_id = p_organisation AND ob.status IN ('trialing', 'active', 'past_due')
        UNION ALL
        SELECT g.extension_id
          FROM commerce.stores s
          JOIN commerce.store_billing b ON b.store_id = s.id
          JOIN commerce.plan_extension_grants g ON g.plan_id = b.plan_id
         WHERE s.organisation_id = p_organisation AND b.status IN ('trialing', 'active', 'past_due')
           AND NOT EXISTS (SELECT 1 FROM commerce.organisation_billing ob WHERE ob.organisation_id = p_organisation)
      ) x
    ), '[]'::jsonb),
    'rows', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
               'extensionId', e.extension_id, 'source', e.source,
               'trialEndsAt', e.trial_ends_at, 'endedAt', e.ended_at, 'graceEndsAt', e.grace_ends_at))
        FROM commerce.organisation_extensions e
       WHERE e.organisation_id = p_organisation
    ), '[]'::jsonb)
  );
$$;
--> statement-breakpoint

-- commerce.extension_on() as before, and a complimentary account has every one.
CREATE OR REPLACE FUNCTION commerce.extension_on(p_store uuid, p_extension text) RETURNS boolean
    LANGUAGE plpgsql STABLE
    SET search_path TO ''
    AS $$
DECLARE
  v_launched timestamptz;
  v_organisation uuid;
BEGIN
  SELECT ps.extensions_launched_at INTO v_launched FROM commerce.platform_settings ps;
  -- Until extensions are sold, every account has every extension.
  IF v_launched IS NULL OR v_launched > now() THEN
    RETURN true;
  END IF;
  SELECT s.organisation_id INTO v_organisation FROM commerce.stores s WHERE s.id = p_store;
  -- A store nobody owns yet has none.
  IF v_organisation IS NULL THEN
    RETURN false;
  END IF;
  -- Kaizena Flow's own account has every one, and so has an account an owner of the platform owns (D1046).
  IF EXISTS (SELECT 1 FROM commerce.organisations o WHERE o.id = v_organisation AND o.platform)
     OR commerce.organisation_complimentary(v_organisation) THEN
    RETURN true;
  END IF;
  -- The account's plan includes it (billed through its account), or else the plan of one of its stores.
  IF EXISTS (SELECT 1 FROM commerce.organisation_billing ob WHERE ob.organisation_id = v_organisation) THEN
    IF EXISTS (
      SELECT 1 FROM commerce.organisation_billing ob
        JOIN commerce.plan_extension_grants g ON g.plan_id = ob.plan_id AND g.extension_id = p_extension
       WHERE ob.organisation_id = v_organisation AND ob.status IN ('trialing', 'active', 'past_due')
    ) THEN
      RETURN true;
    END IF;
  ELSIF EXISTS (
    SELECT 1
      FROM commerce.stores s
      JOIN commerce.store_billing b ON b.store_id = s.id AND b.status IN ('trialing', 'active', 'past_due')
      JOIN commerce.plan_extension_grants g ON g.plan_id = b.plan_id AND g.extension_id = p_extension
     WHERE s.organisation_id = v_organisation
  ) THEN
    RETURN true;
  END IF;
  -- Its own row: a trial that has not ended or is in its grace period, or a purchase still paid for or in its grace period.
  RETURN EXISTS (
    SELECT 1 FROM commerce.organisation_extensions e
     WHERE e.organisation_id = v_organisation AND e.extension_id = p_extension
       AND ((e.source = 'trial' AND (now() < e.trial_ends_at OR now() < e.grace_ends_at))
         OR (e.source <> 'trial' AND (e.ended_at IS NULL OR now() < e.ended_at OR now() < e.grace_ends_at)))
  );
END;
$$;
