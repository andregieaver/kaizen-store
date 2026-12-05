-- A drill store's traces outside its own rows go with it (D936): `commerce.purge_drill_store()` now also deletes the mail sent to its test
-- address, the cache's daily counts by its address or id, and the drill's result that names it.

CREATE OR REPLACE FUNCTION commerce.purge_drill_store(p_store uuid) RETURNS integer
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $_$
DECLARE
  v_account uuid;
  v_table record;
  v_left text[];
  v_count integer;
  v_round_count integer;
  v_total integer := 0;
  v_round integer := 0;
  v_org uuid;
  v_slug text;
  v_email text;
BEGIN
  SELECT d.account_id, d.slug INTO v_account, v_slug FROM commerce.drill_stores d
   WHERE d.store_id = p_store AND d.purged_at IS NULL AND d.purge_after <= now()
     FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'drill_stores.not_due: only a drill store past its time is purged' USING ERRCODE = 'check_violation';
  END IF;
  -- A drill store never sells; one with an order is left for a person.
  IF EXISTS (SELECT 1 FROM commerce.orders o WHERE o.store_id = p_store) THEN
    RAISE EXCEPTION 'drill_stores.has_orders: the drill store has orders and is kept' USING ERRCODE = 'check_violation';
  END IF;
  -- A live Stripe account takes real money: such a store is left for a person.
  IF EXISTS (SELECT 1 FROM commerce.stripe_accounts sa WHERE sa.store_id = p_store AND sa.mode = 'live') THEN
    RAISE EXCEPTION 'drill_stores.has_live_payments: the drill store has a live Stripe account and is kept' USING ERRCODE = 'check_violation';
  END IF;
  -- Someone who made themselves a lasting member keeps it: only the test account and the asking admin's timed membership are expected.
  IF EXISTS (
    SELECT 1 FROM commerce.store_members m
     WHERE m.store_id = p_store AND m.account_id IS DISTINCT FROM v_account AND (m.expires_at IS NULL OR m.expires_at > now() + interval '30 days')
  ) THEN
    RAISE EXCEPTION 'drill_stores.kept: someone else is a lasting member of the drill store' USING ERRCODE = 'check_violation';
  END IF;

  -- Its test-mode Stripe accounts are kept on the record, for `purgeDrillStores()` to close in Stripe once the rows are gone.
  UPDATE commerce.drill_stores d
     SET stripe_account_ids = ARRAY(SELECT DISTINCT sa.account_id FROM commerce.stripe_accounts sa WHERE sa.store_id = p_store AND sa.mode = 'test' ORDER BY 1)
   WHERE d.store_id = p_store;

  PERFORM set_config('commerce.sandbox_purge', p_store::text, true);
  LOOP
    v_round := v_round + 1;
    v_round_count := 0;
    v_left := '{}';
    FOR v_table IN
      SELECT c.relname::text AS name
        FROM pg_catalog.pg_class c
        JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'commerce'
        JOIN pg_catalog.pg_attribute a ON a.attrelid = c.oid AND a.attname = 'store_id' AND NOT a.attisdropped
       WHERE c.relkind IN ('r', 'p') AND NOT c.relispartition AND c.relname NOT IN ('stores', 'drill_stores', 'sandboxes')
       ORDER BY c.relname
    LOOP
      BEGIN
        EXECUTE format('DELETE FROM commerce.%I WHERE store_id = $1', v_table.name) USING p_store;
        GET DIAGNOSTICS v_count = ROW_COUNT;
        v_round_count := v_round_count + v_count;
      EXCEPTION WHEN foreign_key_violation THEN
        v_left := v_left || v_table.name;
      END;
    END LOOP;
    BEGIN
      DELETE FROM commerce.stores WHERE id = p_store;
      GET DIAGNOSTICS v_count = ROW_COUNT;
      v_round_count := v_round_count + v_count;
    EXCEPTION WHEN foreign_key_violation THEN
      v_left := v_left || 'stores'::text;
    END;
    v_total := v_total + v_round_count;
    EXIT WHEN cardinality(v_left) = 0 AND v_round_count = 0;
    IF v_round_count = 0 OR v_round >= 20 THEN
      RAISE EXCEPTION 'drill_stores.purge_stuck: rows of % are still pointed at', array_to_string(v_left, ', ') USING ERRCODE = 'foreign_key_violation';
    END IF;
  END LOOP;
  PERFORM set_config('commerce.sandbox_purge', '', true);

  -- What names the store outside its own rows: the cache's daily counts by its address or id, and the drill's result (the run that made
  -- it, found by its address in the result's words); a run of the drill alone goes, another run keeps its other results.
  DELETE FROM commerce.cache_events_daily WHERE subject IN (v_slug, p_store::text);
  DELETE FROM commerce.live_drills l
   WHERE l.status = 'done' AND l.kinds = ARRAY['dream_factory']
     AND EXISTS (SELECT 1 FROM jsonb_array_elements(l.results) x WHERE x->>'kind' = 'dream_factory' AND position(v_slug IN x->>'detail') > 0);
  UPDATE commerce.live_drills l
     SET results = (SELECT coalesce(jsonb_agg(x ORDER BY o), '[]'::jsonb) FROM jsonb_array_elements(l.results) WITH ORDINALITY AS e(x, o)
                     WHERE NOT (x->>'kind' = 'dream_factory' AND position(v_slug IN x->>'detail') > 0)),
         kinds = array_remove(l.kinds, 'dream_factory')
   WHERE l.status = 'done' AND 'dream_factory' = ANY (l.kinds) AND cardinality(l.kinds) > 1
     AND EXISTS (SELECT 1 FROM jsonb_array_elements(l.results) x WHERE x->>'kind' = 'dream_factory' AND position(v_slug IN x->>'detail') > 0);

  -- The test account and its own organisation, when nothing else holds them: only an address the drill makes, never an admin.
  SELECT a.email INTO v_email FROM commerce.accounts a
   WHERE a.id = v_account AND NOT a.platform_admin AND a.email ~ '^delivered\+dream[0-9]+@resend\.dev$';
  IF v_email IS NOT NULL AND NOT EXISTS (SELECT 1 FROM commerce.store_members m WHERE m.account_id = v_account) THEN
    -- The mail the sign-up sent the test address (the confirmation, the approval, notices about its account).
    DELETE FROM commerce.email_messages WHERE lower(to_address) = lower(v_email);
    FOR v_org IN
      SELECT om.organisation_id FROM commerce.organisation_members om
       WHERE om.account_id = v_account
         AND NOT EXISTS (SELECT 1 FROM commerce.organisation_members o2 WHERE o2.organisation_id = om.organisation_id AND o2.account_id <> v_account)
         AND NOT EXISTS (SELECT 1 FROM commerce.stores s WHERE s.organisation_id = om.organisation_id)
         AND NOT EXISTS (SELECT 1 FROM commerce.organisations o WHERE o.id = om.organisation_id AND o.platform)
    LOOP
      BEGIN
        FOR v_table IN
          SELECT k.conrelid::regclass::text AS name, a.attname::text AS col
            FROM pg_catalog.pg_constraint k
            JOIN pg_catalog.pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = k.conkey[1]
           WHERE k.contype = 'f' AND k.confrelid = 'commerce.organisations'::regclass AND cardinality(k.conkey) = 1
             AND k.conrelid <> 'commerce.stores'::regclass
        LOOP
          EXECUTE format('DELETE FROM %s WHERE %I = $1', v_table.name, v_table.col) USING v_org;
        END LOOP;
        DELETE FROM commerce.organisations WHERE id = v_org;
      EXCEPTION WHEN foreign_key_violation OR restrict_violation OR check_violation THEN
        NULL;
      END;
    END LOOP;
    BEGIN
      DELETE FROM commerce.accounts WHERE id = v_account;
    EXCEPTION WHEN foreign_key_violation OR restrict_violation THEN
      NULL;
    END;
  END IF;

  UPDATE commerce.drill_stores SET purged_at = now() WHERE store_id = p_store;
  RETURN v_total;
END;
$_$;
