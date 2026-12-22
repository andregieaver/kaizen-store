-- The active bundle that sells each of `p_products` only together with the others in it (D1078, `products.bundle_together`), the oldest where
-- there are several. No row for a product sold by itself, which is nearly every product: a bundle switched off, archived or a draft holds none.
CREATE FUNCTION commerce.sold_together(p_store uuid, p_products uuid[]) RETURNS TABLE(product_id uuid, bundle_id uuid)
    LANGUAGE sql STABLE
    SET search_path TO ''
    SET jit TO 'off'
    AS $$
  select distinct on (cv.product_id) cv.product_id, b.id
    from commerce.product_variants cv
    join commerce.bundle_components bc on bc.store_id = cv.store_id and bc.component_variant_id = cv.id
    join commerce.product_variants bv on bv.store_id = bc.store_id and bv.id = bc.bundle_variant_id
    join commerce.products b on b.store_id = bv.store_id and b.id = bv.product_id and b.kind = 'bundle' and b.status = 'active' and b.bundle_together
   where cv.store_id = p_store and cv.product_id = any (p_products)
   order by cv.product_id, b.created_at, b.id
$$;
--> statement-breakpoint

-- Whether products can be bought now (D1053, D1055), as before, with two answers more (D1078):
--
-- - A bundle (D322) is bought as its parts are. This function answered for the product asked about and never looked inside a bundle, so a
--   package holding a work outside its showroom's dates, or one on auction, could still be put in a cart and paid for. Now a bundle is open
--   only while it and every product in it that has an answer are open; while closed it opens when the last of them does (no date where one of
--   them says none, or where another would have ended by then); while open it can be bought until the first of them ends.
-- - A product sold only together with others (`commerce.sold_together()`) is closed by itself, with no date to say. That never closes the
--   bundle that sells it.
--
-- A store with no showroom with dates, no lot that holds a work and no bundle (nearly every store) is answered after three looks at three
-- small indexes.
CREATE OR REPLACE FUNCTION commerce.buying_dates(p_store uuid, p_products uuid[]) RETURNS TABLE(product_id uuid, open boolean, opens text, until text)
    LANGUAGE plpgsql STABLE
    SET search_path TO ''
    SET jit TO 'off'
    AS $$
#variable_conflict use_column
DECLARE
  v_dated boolean;
  v_together uuid[] := '{}';
  v_asked uuid[] := p_products;
BEGIN
  v_dated := EXISTS (SELECT 1 FROM commerce.pages pg WHERE pg.store_id = p_store AND pg.buy_windows IS NOT NULL AND pg.type <> 'variant')
          OR EXISTS (SELECT 1 FROM commerce.auction_lots l WHERE l.store_id = p_store AND l.status IN ('open', 'settling', 'unpaid'));
  IF EXISTS (SELECT 1 FROM commerce.bundle_components bc WHERE bc.store_id = p_store) THEN
    v_together := array(SELECT t.product_id FROM commerce.sold_together(p_store, p_products) t);
    RETURN QUERY SELECT u.id, false, null::text, null::text FROM unnest(v_together) AS u (id);
    IF v_dated THEN
      -- The products asked about and, for each bundle among them, the products it is made of.
      v_asked := array(
        SELECT u.id FROM unnest(p_products) AS u (id)
        UNION
        SELECT cv.product_id
          FROM commerce.products b
          JOIN commerce.product_variants bv ON bv.store_id = b.store_id AND bv.product_id = b.id
          JOIN commerce.bundle_components bc ON bc.store_id = bv.store_id AND bc.bundle_variant_id = bv.id
          JOIN commerce.product_variants cv ON cv.store_id = bc.store_id AND cv.id = bc.component_variant_id
         WHERE b.store_id = p_store AND b.id = ANY (p_products) AND b.kind = 'bundle');
    END IF;
  END IF;
  IF NOT v_dated THEN
    RETURN;
  END IF;
  RETURN QUERY
  with said as (
    select w.product_id, w.opens collate "C" as opens, w.until collate "C" as until, w.auction, n.at,
           not w.auction and (w.opens is null or w.opens <= n.at) and (w.until is null or n.at < w.until) as open
      from commerce.showroom_windows(p_store, v_asked) w
     cross join (select to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') collate "C" as at) n
    union all
    select l.product_id, null, null, true, null, false
      from commerce.auction_lots l
     where l.store_id = p_store and l.product_id = any (v_asked) and l.status in ('open', 'settling', 'unpaid')
  ), own as materialized (
    -- What each product says of itself.
    select s.product_id,
           bool_or(s.open) and not bool_or(s.auction) as open,
           case when bool_or(s.auction) then null else min(s.opens) filter (where s.opens > s.at) end as opens,
           case when bool_or(s.auction) or bool_or(s.open and s.until is null) then null else max(s.until) filter (where s.open) end as until
      from said s
     group by s.product_id
  ), made as (
    -- Each product asked about beside whatever has a say in it: itself, and for a bundle each product it is made of.
    select u.id as asked, u.id as product_id from unnest(p_products) as u (id)
    union
    select b.id, cv.product_id
      from commerce.products b
      join commerce.product_variants bv on bv.store_id = b.store_id and bv.product_id = b.id
      join commerce.bundle_components bc on bc.store_id = bv.store_id and bc.bundle_variant_id = bv.id
      join commerce.product_variants cv on cv.store_id = bc.store_id and cv.id = bc.component_variant_id
     where b.store_id = p_store and b.id = any (p_products) and b.kind = 'bundle'
  ), all_said as (
    select m.asked,
           bool_and(o.open) as open,
           bool_or(not o.open and o.opens is null) as undated,
           max(o.opens) filter (where not o.open) as opens,
           min(o.until) filter (where o.open) as until
      from made m
      join own o on o.product_id = m.product_id
     where not m.asked = any (v_together)
     group by m.asked
  )
  select a.asked, a.open,
         case when a.open or a.undated or a.until <= a.opens then null else a.opens end,
         case when a.open then a.until end
    from all_said a;
END;
$$;
