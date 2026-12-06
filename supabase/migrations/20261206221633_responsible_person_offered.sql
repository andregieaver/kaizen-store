-- D943: the areas a responsible person is asked for come from the countries a store offers (D178), as the product check in code
-- already reads them (`store.markets`): every active market while Several countries is on, else the store's own alone
-- (`commerce.home_market()`), the same test `commerce.market_offered()` makes. Before, every active market row counted, so a store
-- made from the template (Norway, with Sweden and Denmark left active behind Several countries) was asked for an EU responsible
-- person for countries it does not sell in, and the publish check refused what the admin had passed.
CREATE OR REPLACE FUNCTION commerce.responsible_person_areas(p_store uuid, p_maker character) RETURNS text[]
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  SELECT coalesce(array_agg(DISTINCT t.area ORDER BY t.area DESC), '{}')
    FROM (
      SELECT coalesce(r.responsible_person, CASE WHEN commerce.is_established_in('eu', mk.code) THEN 'eu' ELSE 'none' END) AS area
        FROM commerce.markets mk
        LEFT JOIN commerce.product_safety_rules r ON r.destination = mk.code
       WHERE mk.store_id = p_store AND mk.active
         AND (commerce.feature_on(p_store, 'countries') OR mk.code = commerce.home_market(p_store))
    ) t
   WHERE t.area <> 'none' AND NOT commerce.is_established_in(t.area, p_maker);
$$;
