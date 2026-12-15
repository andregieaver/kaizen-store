-- Courses without a store (D1005, docs/courses.md step C4.1): an account that buys Courses with no store gets a course site from its
-- workspace (D748 E7), so the extension is standalone now and no longer store-only. Every workspace has the Courses feature, as it has
-- Projects: the site opens once the account has the extension (coursesOn()). Every number here stays the platform admin's to change at
-- Platform -> Plans -> Extensions.
UPDATE commerce.extensions SET standalone = true, store_only = false WHERE id = 'courses';
--> statement-breakpoint
CREATE OR REPLACE FUNCTION commerce.make_workspace(p_account uuid, p_name text, p_country text, p_currency text, p_locale text) RETURNS uuid
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
DECLARE
  v_organisation uuid := commerce.account_organisation(p_account, p_name);
  v_id uuid;
BEGIN
  SELECT s.id INTO v_id FROM commerce.stores s WHERE s.organisation_id = v_organisation AND s.workspace;
  IF v_id IS NOT NULL THEN
    RETURN v_id;
  END IF;
  IF p_country IS NULL OR p_country !~ '^[A-Z]{2}$' OR p_currency IS NULL OR p_currency !~ '^[A-Z]{3}$' OR coalesce(btrim(p_locale), '') = '' THEN
    RAISE EXCEPTION 'workspaces.market: a workspace needs a country, a currency and a language' USING ERRCODE = 'check_violation';
  END IF;
  PERFORM set_config('commerce.workspace_change', 'make', true);
  INSERT INTO commerce.stores (slug, name, workspace, private_mode, country, locales, created_by, features, modules)
  VALUES ('ws-' || substr(md5(gen_random_uuid()::text), 1, 12), coalesce(nullif(btrim(p_name), ''), 'Workspace'), true, true, p_country,
          ARRAY[p_locale], p_account, ARRAY['sales', 'projects', 'courses'], ARRAY['work'])
  RETURNING id INTO v_id;
  PERFORM set_config('commerce.workspace_change', '', true);
  INSERT INTO commerce.markets (store_id, code, currency, default_locale, locales, active)
  VALUES (v_id, p_country, p_currency, p_locale, ARRAY[p_locale], true);
  INSERT INTO commerce.store_members (store_id, account_id, role) VALUES (v_id, p_account, 'owner');
  RETURN v_id;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION commerce.make_workspace(uuid, text, text, text, text) FROM PUBLIC;
--> statement-breakpoint
UPDATE commerce.stores SET features = array_append(features, 'courses') WHERE workspace AND NOT ('courses' = ANY (features));
--> statement-breakpoint
-- A workspace's address from its business's name (D1005): its course site, and the pages its emails link to, are read by people, so a
-- workspace made now is named as a store is (the code picks a free address, freeSlug()) in the same transaction that made it. A workspace
-- made before keeps its `ws-` address: links to it are out in emails, and a store's address never changes after. Answers the workspace,
-- named or not: an address taken in the meantime, or one a store may not have, keeps the made one.
CREATE FUNCTION commerce.name_workspace(p_store uuid, p_slug text) RETURNS uuid
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
BEGIN
  IF p_slug IS NOT NULL THEN
    BEGIN
      UPDATE commerce.stores SET slug = p_slug
       WHERE id = p_store AND workspace AND slug ~ '^ws-[0-9a-f]{12}$' AND created_at = now();
    EXCEPTION WHEN unique_violation OR check_violation THEN
      NULL;
    END;
  END IF;
  RETURN p_store;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION commerce.name_workspace(uuid, text) FROM PUBLIC;
