-- A set of works auctioned as one lot (D1079, `docs/showroom.md` S7.7). A set is a bundle (D322), and its lot is the bundle's own.
--
-- The sets a store auctions as one lot, among those that are, or hold, one of `p_products`: a row for each product in each. A set is one lot
--
-- - while a lot holds it, whatever the bundle or its pages say since: bidders are held to what they were told;
-- - else while its bundle is active, no lot holds a product of it by itself, and either its products are sold only together (D1078) and it
--   or one of them hangs in a showroom that sells by auction, or it hangs there itself and none of them does.
--
-- Two sets that share a product are never both a lot: a set a lot holds goes first, then the older bundle. Nothing for a store without
-- bundles, or for products in none, which is nearly every ask, after two looks at small indexes.
CREATE FUNCTION commerce.auction_sets(p_store uuid, p_products uuid[]) RETURNS TABLE(bundle_id uuid, product_id uuid)
    LANGUAGE plpgsql STABLE
    SET search_path TO ''
    SET jit TO 'off'
    AS $$
#variable_conflict use_column
DECLARE
  v_asked uuid[];
  v_near uuid[];
BEGIN
  v_asked := array(
    SELECT b.id FROM commerce.products b WHERE b.store_id = p_store AND b.id = ANY (p_products) AND b.kind = 'bundle'
    UNION
    SELECT bv.product_id
      FROM commerce.product_variants cv
      JOIN commerce.bundle_components bc ON bc.store_id = cv.store_id AND bc.component_variant_id = cv.id
      JOIN commerce.product_variants bv ON bv.store_id = bc.store_id AND bv.id = bc.bundle_variant_id
     WHERE cv.store_id = p_store AND cv.product_id = ANY (p_products));
  IF cardinality(v_asked) = 0 THEN
    RETURN;
  END IF;
  -- With them, every bundle that shares a product with one of them: it may go first.
  v_near := array(
    SELECT u.id FROM unnest(v_asked) AS u (id)
    UNION
    SELECT nv.product_id
      FROM commerce.product_variants bv
      JOIN commerce.bundle_components bc ON bc.store_id = bv.store_id AND bc.bundle_variant_id = bv.id
      JOIN commerce.product_variants cv ON cv.store_id = bc.store_id AND cv.id = bc.component_variant_id
      JOIN commerce.product_variants sv ON sv.store_id = cv.store_id AND sv.product_id = cv.product_id
      JOIN commerce.bundle_components nc ON nc.store_id = sv.store_id AND nc.component_variant_id = sv.id
      JOIN commerce.product_variants nv ON nv.store_id = nc.store_id AND nv.id = nc.bundle_variant_id
     WHERE bv.store_id = p_store AND bv.product_id = ANY (v_asked));
  RETURN QUERY
  with part as materialized (
    select distinct bv.product_id as bundle_id, cv.product_id
      from commerce.product_variants bv
      join commerce.bundle_components bc on bc.store_id = bv.store_id and bc.bundle_variant_id = bv.id
      join commerce.product_variants cv on cv.store_id = bc.store_id and cv.id = bc.component_variant_id
     where bv.store_id = p_store and bv.product_id = any (v_near)
  ), hung as materialized (
    -- The bundles and the products in them that a showroom sells by auction.
    select distinct w.product_id
      from commerce.showroom_windows(p_store, array(select u.id from unnest(v_near) as u (id) union select part.product_id from part)) w
     where w.auction
  ), held as materialized (
    select l.product_id
      from commerce.auction_lots l
     where l.store_id = p_store and l.status in ('open', 'settling', 'unpaid')
       and l.product_id in (select u.id from unnest(v_near) as u (id) union select part.product_id from part)
  ), able as (
    select b.id, b.created_at, b.id in (select held.product_id from held) as held
      from commerce.products b
     where b.store_id = p_store and b.id = any (v_near)
       and (b.id in (select held.product_id from held)
            or (b.status = 'active'
                and not exists (select 1 from part join held on held.product_id = part.product_id where part.bundle_id = b.id)
                and case when exists (select 1 from part join hung on hung.product_id = part.product_id where part.bundle_id = b.id)
                         then b.bundle_together
                         else b.id in (select hung.product_id from hung) end))
  )
  select part.bundle_id, part.product_id
    from able
    join part on part.bundle_id = able.id
   where able.id = any (v_asked)
     and (able.held or not exists (
           select 1 from able first
             join part theirs on theirs.bundle_id = first.id
             join part ours on ours.bundle_id = able.id and ours.product_id = theirs.product_id
            where first.id <> able.id and (not first.held, first.created_at, first.id) < (not able.held, able.created_at, able.id)));
END;
$$;
--> statement-breakpoint

-- The showroom that sells each of `p_products` by auction (D1055), as before, with sets (D1079): a set that is one lot is sold by the
-- showroom of the works in it, or its own; a work in such a set by none, since it takes no bids of its own; and a bundle that is not one
-- lot by none.
CREATE OR REPLACE FUNCTION commerce.auction_windows(p_store uuid, p_products uuid[], p_at text) RETURNS TABLE(product_id uuid, page_id uuid, opens text, until text, turn integer)
    LANGUAGE sql STABLE
    SET search_path TO ''
    SET jit TO 'off'
    AS $$
  with sets as materialized (
    select s.bundle_id, s.product_id from commerce.auction_sets(p_store, p_products) s
  ), sold as materialized (
    -- Each lot asked about beside the products whose showrooms sell it.
    select u.id as lot, u.id as product_id
      from unnest(p_products) as u (id)
     where not exists (select 1 from sets where sets.product_id = u.id)
       and (exists (select 1 from sets where sets.bundle_id = u.id)
            or not exists (select 1 from commerce.products b where b.store_id = p_store and b.id = u.id and b.kind = 'bundle'))
    union
    select s.bundle_id, s.product_id from sets s where s.bundle_id = any (p_products)
  )
  select distinct on (sold.lot) sold.lot, w.page_id, w.opens, w.until, t.turn
    from commerce.showroom_windows(p_store, array(select distinct sold.product_id from sold)) w
    join sold on sold.product_id = w.product_id
   cross join lateral (
     select case when p_at collate "C" >= w.until collate "C" then 2 when w.opens collate "C" > p_at collate "C" then 1 else 0 end as turn
   ) t
   where w.auction
   order by sold.lot, t.turn, (case t.turn when 0 then w.until when 1 then w.opens end) collate "C", w.until collate "C" desc
$$;
--> statement-breakpoint

-- Whether products can be bought now (D1053, D1055, D1078), as before, with one answer more (D1079): a work in a set that is auctioned as
-- one lot is held while the set is, though it is not marked as sold only together and hangs in no auction itself.
CREATE OR REPLACE FUNCTION commerce.buying_dates(p_store uuid, p_products uuid[]) RETURNS TABLE(product_id uuid, open boolean, opens text, until text)
    LANGUAGE plpgsql STABLE
    SET search_path TO ''
    SET jit TO 'off'
    AS $$
#variable_conflict use_column
DECLARE
  v_dated boolean;
  v_bundles boolean;
  v_together uuid[] := '{}';
  v_asked uuid[] := p_products;
BEGIN
  v_dated := EXISTS (SELECT 1 FROM commerce.pages pg WHERE pg.store_id = p_store AND pg.buy_windows IS NOT NULL AND pg.type <> 'variant')
          OR EXISTS (SELECT 1 FROM commerce.auction_lots l WHERE l.store_id = p_store AND l.status IN ('open', 'settling', 'unpaid'));
  v_bundles := EXISTS (SELECT 1 FROM commerce.bundle_components bc WHERE bc.store_id = p_store);
  IF v_bundles THEN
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
    union all
    -- A work in a set that is auctioned as one lot (D1079) is held with it, wherever the set's lot comes from.
    select s.product_id, null, null, true, null, false
      from commerce.auction_sets(p_store, v_asked) s
     where v_bundles and s.product_id = any (v_asked)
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
