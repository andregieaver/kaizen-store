-- The Dream Factory drill's stores delete themselves (D936). `commerce.drill_stores` (the previous migration) records each store a drill
-- made; once its `purge_after` passes, `commerce.purge_drill_store()` deletes every row of the store, the store, and its test account and
-- organisation when nothing else holds them. The guards that keep rows for ever elsewhere (prices, stock movements, the audit log, an
-- owner kept) already let a sandbox's purge through `commerce.sandbox_purging()`; a due drill store is let through the same way, for that
-- store only and only while its purge runs.

CREATE OR REPLACE FUNCTION commerce.sandbox_purging(p_store uuid) RETURNS boolean
    LANGUAGE plpgsql STABLE
    SET search_path TO ''
    AS $$
BEGIN
  IF p_store IS NULL OR COALESCE(current_setting('commerce.sandbox_purge', true), '') <> p_store::text THEN
    RETURN false;
  END IF;
  RETURN EXISTS (
    SELECT 1 FROM commerce.sandboxes x JOIN commerce.stores s ON s.id = x.store_id
     WHERE x.store_id = p_store AND x.state = 'expired' AND s.sandbox AND s.status = 'closed'
  ) OR EXISTS (
    SELECT 1 FROM commerce.drill_stores d
     WHERE d.store_id = p_store AND d.purged_at IS NULL AND d.purge_after <= now()
  );
END;
$$;
--> statement-breakpoint

CREATE FUNCTION commerce.purge_drill_store(p_store uuid) RETURNS integer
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
BEGIN
  SELECT d.account_id INTO v_account FROM commerce.drill_stores d
   WHERE d.store_id = p_store AND d.purged_at IS NULL AND d.purge_after <= now()
     FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'drill_stores.not_due: only a drill store past its time is purged' USING ERRCODE = 'check_violation';
  END IF;
  -- A drill store never sells; one with an order is left for a person.
  IF EXISTS (SELECT 1 FROM commerce.orders o WHERE o.store_id = p_store) THEN
    RAISE EXCEPTION 'drill_stores.has_orders: the drill store has orders and is kept' USING ERRCODE = 'check_violation';
  END IF;
  -- Someone who made themselves a lasting member keeps it: only the test account and the asking admin's timed membership are expected.
  IF EXISTS (
    SELECT 1 FROM commerce.store_members m
     WHERE m.store_id = p_store AND m.account_id IS DISTINCT FROM v_account AND (m.expires_at IS NULL OR m.expires_at > now() + interval '30 days')
  ) THEN
    RAISE EXCEPTION 'drill_stores.kept: someone else is a lasting member of the drill store' USING ERRCODE = 'check_violation';
  END IF;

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

  -- The test account and its own organisation, when nothing else holds them: only an address the drill makes, never an admin.
  IF v_account IS NOT NULL AND EXISTS (
    SELECT 1 FROM commerce.accounts a
     WHERE a.id = v_account AND NOT a.platform_admin AND a.email ~ '^delivered\+dream[0-9]+@resend\.dev$'
  ) AND NOT EXISTS (SELECT 1 FROM commerce.store_members m WHERE m.account_id = v_account) THEN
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
--> statement-breakpoint

REVOKE ALL ON FUNCTION commerce.purge_drill_store(uuid) FROM PUBLIC;
--> statement-breakpoint

-- The seven drill stores deleted by hand on 5 December 2026 (D936): already purged, so the job removes the files they left in Storage.
INSERT INTO commerce.drill_stores (store_id, slug, purge_after, purged_at) VALUES
  ('e353ac67-fc27-4b46-a3e0-33f49966cecc', 'dream-drill-202610301505', '2026-11-13 15:05:30+00', '2026-12-05 18:00:00+00'),
  ('bbcd4f8e-d3b1-4e47-a6e5-36fdce9adbbf', 'dream-drill-202610301535', '2026-11-13 15:35:02+00', '2026-12-05 18:00:00+00'),
  ('dde61153-39f0-4a4c-8da6-8323dfe0230b', 'dream-drill-202610301600', '2026-11-13 16:00:08+00', '2026-12-05 18:00:00+00'),
  ('84006b89-10eb-462a-9288-b06ecc4a59c2', 'dream-drill-202610301625', '2026-11-13 16:25:02+00', '2026-12-05 18:00:00+00'),
  ('100abf7a-ddb2-488b-84f6-7befdfdbf02b', 'dream-drill-202610301655', '2026-11-13 16:55:04+00', '2026-12-05 18:00:00+00'),
  ('fab99764-a16c-498d-b532-3144f5498a7b', 'dream-drill-202611020740', '2026-11-16 07:40:04+00', '2026-12-05 18:00:00+00'),
  ('b22a7d53-89b6-42ce-b4c1-5d5823a84942', 'dream-drill-202611021030', '2026-11-16 10:30:08+00', '2026-12-05 18:00:00+00')
ON CONFLICT (store_id) DO NOTHING;
