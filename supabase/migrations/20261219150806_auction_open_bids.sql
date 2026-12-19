-- Open or hidden bidding (D1062, `docs/showroom.md` S7.5): the owner chooses in the builder. Hidden (as before, D1055): a bid is the most a
-- bidder would pay, bid for them a step at a time, and nobody sees another's limit. Open: a bid is the amount offered, the highest leads at
-- its own amount, and every bid is listed beside the work with its time, its bidders numbered, never named. The first bid's showroom
-- decides, and the lot keeps it (`auction_lots.open_bids`), so bidders are held to what they were told. Everything else is the same.

CREATE OR REPLACE FUNCTION commerce.replay_lot(p_lot uuid) RETURNS void
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
DECLARE
  v_price bigint;
  v_leader uuid;
  v_leader_customer uuid;
  v_leader_max bigint;
  v_count integer := 0;
  v_open boolean;
  b record;
BEGIN
  SELECT l.start_minor, l.open_bids INTO v_price, v_open FROM commerce.auction_lots l WHERE l.id = p_lot;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  FOR b IN
    SELECT x.id, x.customer_id, x.max_minor FROM commerce.auction_bids x
     WHERE x.lot_id = p_lot AND x.removed_at IS NULL AND x.customer_id IS NOT NULL
     ORDER BY x.placed_at, x.id
  LOOP
    IF v_open THEN
      -- Open bidding (D1062): a bid is the amount offered; the highest leads at its own amount, the earlier of two equal ones.
      v_count := v_count + 1;
      IF v_leader IS NULL OR b.max_minor > v_leader_max THEN
        v_leader := b.id; v_leader_customer := b.customer_id; v_leader_max := b.max_minor; v_price := greatest(v_price, b.max_minor);
      END IF;
    ELSIF v_leader IS NULL THEN
      v_leader := b.id; v_leader_customer := b.customer_id; v_leader_max := b.max_minor; v_count := v_count + 1;
    ELSIF b.customer_id = v_leader_customer THEN
      IF b.max_minor > v_leader_max THEN
        v_leader := b.id; v_leader_max := b.max_minor;
      END IF;
    ELSIF b.max_minor > v_leader_max THEN
      v_price := greatest(v_price, least(b.max_minor, v_leader_max + commerce.bid_step(v_leader_max)));
      v_leader := b.id; v_leader_customer := b.customer_id; v_leader_max := b.max_minor; v_count := v_count + 1;
    ELSE
      v_price := greatest(v_price, least(v_leader_max, b.max_minor + commerce.bid_step(b.max_minor)));
      v_count := v_count + 1;
    END IF;
  END LOOP;
  UPDATE commerce.auction_lots l SET leader_bid_id = v_leader, price_minor = v_price, bid_count = v_count, updated_at = now() WHERE l.id = p_lot;
END;
$$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION commerce.place_bid(p_store uuid, p_product uuid, p_variant uuid, p_market text, p_currency text, p_start bigint, p_customer uuid, p_max bigint)
    RETURNS TABLE(outcome text, lot_id uuid, price_minor bigint, min_minor bigint, ends_at timestamp with time zone, bid_count integer, outbid uuid)
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
#variable_conflict use_column
DECLARE
  v_lot commerce.auction_lots%ROWTYPE;
  v_win record;
  v_now timestamptz;
  v_at text;
  v_was uuid;
  v_was_max bigint;
  v_leads uuid;
  v_min bigint;
  v_open boolean;
BEGIN
  IF p_customer IS NULL THEN
    RAISE EXCEPTION 'place_bid: a bid needs its bidder';
  END IF;
  SELECT * INTO v_lot FROM commerce.auction_lots l
   WHERE l.store_id = p_store AND l.product_id = p_product AND l.status IN ('open', 'settling', 'unpaid')
     FOR UPDATE;
  IF NOT FOUND THEN
    -- The first bid makes the lot, from the showroom that sells the work by auction.
    v_at := to_char(clock_timestamp() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
    SELECT w.page_id, w.until, w.turn INTO v_win FROM commerce.auction_windows(p_store, ARRAY[p_product], v_at) w;
    IF NOT FOUND THEN
      RETURN QUERY SELECT 'none'::text, NULL::uuid, NULL::bigint, NULL::bigint, NULL::timestamptz, NULL::integer, NULL::uuid;
      RETURN;
    END IF;
    IF v_win.turn = 1 THEN
      RETURN QUERY SELECT 'soon'::text, NULL::uuid, NULL::bigint, p_start, v_win.until::timestamptz, 0, NULL::uuid;
      RETURN;
    END IF;
    IF v_win.turn = 2 THEN
      RETURN QUERY SELECT 'over'::text, NULL::uuid, NULL::bigint, NULL::bigint, v_win.until::timestamptz, 0, NULL::uuid;
      RETURN;
    END IF;
    -- A store's auctions are held in its own country, in that country's currency.
    IF NOT EXISTS (
      SELECT 1 FROM commerce.stores s
        JOIN commerce.markets m ON m.store_id = s.id AND m.code = s.country AND m.active
       WHERE s.id = p_store AND s.country = p_market AND m.currency = p_currency
    ) THEN
      RETURN QUERY SELECT 'market'::text, NULL::uuid, NULL::bigint, NULL::bigint, v_win.until::timestamptz, 0, NULL::uuid;
      RETURN;
    END IF;
    IF p_start IS NULL OR p_start <= 0 THEN
      RAISE EXCEPTION 'place_bid: a first bid needs the price the work starts at';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM commerce.product_variants v WHERE v.store_id = p_store AND v.id = p_variant AND v.product_id = p_product) THEN
      RAISE EXCEPTION 'place_bid: the variant is not one of the work''s';
    END IF;
    IF p_max IS NULL OR p_max < p_start THEN
      RETURN QUERY SELECT 'low'::text, NULL::uuid, NULL::bigint, p_start, v_win.until::timestamptz, 0, NULL::uuid;
      RETURN;
    END IF;
    -- Open bidding when the showroom says so (D1062): a page holding two auctions bids openly if either of them does.
    SELECT EXISTS (
      SELECT 1 FROM commerce.pages pg
       CROSS JOIN LATERAL jsonb_path_query(pg.published, 'strict $.** ? (@.type == "showroom" && @.auction == true && @.bidding == "open")') AS s (value)
       WHERE pg.id = v_win.page_id
    ) INTO v_open;
    INSERT INTO commerce.auction_lots (store_id, product_id, variant_id, page_id, market_code, currency, start_minor, price_minor, soft_seconds, ends_at, open_bids)
    VALUES (p_store, p_product, p_variant, v_win.page_id, p_market, p_currency, p_start, p_start, 180, v_win.until::timestamptz, v_open)
    ON CONFLICT (store_id, product_id) WHERE status IN ('open', 'settling', 'unpaid') DO NOTHING;
    SELECT * INTO v_lot FROM commerce.auction_lots l
     WHERE l.store_id = p_store AND l.product_id = p_product AND l.status IN ('open', 'settling', 'unpaid')
       FOR UPDATE;
    IF NOT FOUND THEN
      -- Another first bid made the lot at the same moment, and it was cancelled before this one could read it.
      RETURN QUERY SELECT 'over'::text, NULL::uuid, NULL::bigint, NULL::bigint, v_win.until::timestamptz, 0, NULL::uuid;
      RETURN;
    END IF;
  END IF;
  v_now := clock_timestamp();
  IF v_lot.status <> 'open' OR v_now >= v_lot.ends_at THEN
    RETURN QUERY SELECT 'over'::text, v_lot.id, v_lot.price_minor, NULL::bigint, v_lot.ends_at, v_lot.bid_count, NULL::uuid;
    RETURN;
  END IF;
  IF v_lot.market_code <> p_market THEN
    RETURN QUERY SELECT 'market'::text, v_lot.id, v_lot.price_minor, NULL::bigint, v_lot.ends_at, v_lot.bid_count, NULL::uuid;
    RETURN;
  END IF;
  SELECT b.customer_id, b.max_minor INTO v_was, v_was_max FROM commerce.auction_bids b WHERE b.id = v_lot.leader_bid_id;
  -- In open bidding the leader does not bid against themself: the lot is said as it stands.
  IF v_lot.open_bids AND v_was = p_customer THEN
    RETURN QUERY SELECT 'leading'::text, v_lot.id, v_lot.price_minor, v_lot.price_minor + commerce.bid_step(v_lot.price_minor), v_lot.ends_at, v_lot.bid_count, NULL::uuid;
    RETURN;
  END IF;
  v_min := CASE WHEN v_was IS NULL THEN v_lot.start_minor
                WHEN v_was = p_customer THEN v_was_max + 1
                ELSE v_lot.price_minor + commerce.bid_step(v_lot.price_minor) END;
  IF p_max IS NULL OR p_max < v_min THEN
    RETURN QUERY SELECT 'low'::text, v_lot.id, v_lot.price_minor, v_min, v_lot.ends_at, v_lot.bid_count, NULL::uuid;
    RETURN;
  END IF;
  INSERT INTO commerce.auction_bids (store_id, lot_id, customer_id, max_minor, placed_at) VALUES (p_store, v_lot.id, p_customer, p_max, v_now);
  PERFORM commerce.replay_lot(v_lot.id);
  -- A bid in the lot's last minutes moves its end, so nobody wins by being last by a second. A leader's own raise changes nothing, and moves nothing.
  IF v_was IS DISTINCT FROM p_customer AND v_lot.ends_at - v_now < make_interval(secs => v_lot.soft_seconds) THEN
    UPDATE commerce.auction_lots l SET ends_at = v_now + make_interval(secs => v_lot.soft_seconds), updated_at = now() WHERE l.id = v_lot.id;
  END IF;
  SELECT * INTO v_lot FROM commerce.auction_lots l WHERE l.id = v_lot.id;
  SELECT b.customer_id INTO v_leads FROM commerce.auction_bids b WHERE b.id = v_lot.leader_bid_id;
  RETURN QUERY SELECT
    CASE WHEN v_leads IS DISTINCT FROM p_customer THEN 'outbid' WHEN v_was = p_customer THEN 'raised' ELSE 'leading' END,
    v_lot.id, v_lot.price_minor, v_lot.price_minor + commerce.bid_step(v_lot.price_minor), v_lot.ends_at, v_lot.bid_count,
    CASE WHEN v_was IS NOT NULL AND v_was <> p_customer AND v_leads = p_customer THEN v_was END;
END;
$$;
--> statement-breakpoint

DROP FUNCTION commerce.auction_state(uuid, uuid[], uuid);
--> statement-breakpoint

CREATE FUNCTION commerce.auction_state(p_store uuid, p_products uuid[], p_customer uuid)
    RETURNS TABLE(product_id uuid, lot_id uuid, status text, market_code text, currency text, opens_at timestamp with time zone,
                  ends_at timestamp with time zone, price_minor bigint, min_minor bigint, bid_count integer, mine text, open boolean)
    LANGUAGE plpgsql STABLE
    SET search_path TO ''
    SET jit TO 'off'
    AS $$
#variable_conflict use_column
BEGIN
  IF NOT EXISTS (SELECT 1 FROM commerce.pages pg WHERE pg.store_id = p_store AND pg.buy_windows IS NOT NULL AND pg.type <> 'variant')
     AND NOT EXISTS (SELECT 1 FROM commerce.auction_lots l WHERE l.store_id = p_store AND l.status IN ('open', 'settling', 'unpaid')) THEN
    RETURN;
  END IF;
  RETURN QUERY
  with at as (
    select now() as ts, to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') collate "C" as txt
  ), pr as (
    select distinct u.id from unnest(p_products) as u (id)
  ), lot as (
    -- A product's lot: the one that holds it, else its newest.
    select distinct on (l.product_id) l.id, l.product_id, l.status, l.market_code, l.currency, l.start_minor, l.price_minor, l.ends_at, l.bid_count, l.leader_bid_id, l.open_bids
      from commerce.auction_lots l
     where l.store_id = p_store and l.product_id in (select pr.id from pr)
     order by l.product_id, (l.status in ('open', 'settling', 'unpaid')) desc, l.created_at desc
  ), win as (
    select w.product_id, w.page_id, w.opens, w.until, w.turn
      from at
     cross join lateral commerce.auction_windows(p_store, p_products, at.txt) w
  ), shown as (
    select pr.id as product_id, lot.id as lot_id, lot.status as lot_status, lot.market_code, lot.currency, lot.start_minor, lot.price_minor, lot.ends_at as lot_ends,
           lot.bid_count, lot.leader_bid_id, lot.open_bids, win.page_id, win.opens, win.until, win.turn, at.ts,
           lot.id is not null and (lot.status in ('open', 'settling', 'unpaid')
                                   or (win.turn = 2 and (win.opens is null or lot.ends_at > win.opens::timestamptz))) as by_lot
      from pr
     cross join at
      left join lot on lot.product_id = pr.id
      left join win on win.product_id = pr.id
     where lot.status in ('open', 'settling', 'unpaid') or win.product_id is not null
  )
  select s.product_id,
         case when s.by_lot then s.lot_id end,
         case when s.by_lot then
                case when s.lot_status = 'open' and s.ts < s.lot_ends then 'live'
                     when s.lot_status in ('open', 'settling', 'unpaid') then 'closing'
                     when s.lot_status = 'sold' then 'sold'
                     else 'over' end
              when s.turn = 1 then 'soon'
              when s.turn = 0 then 'live'
              else 'over' end,
         case when s.by_lot then s.market_code::text end,
         case when s.by_lot then s.currency::text end,
         case when not s.by_lot and s.turn = 1 then s.opens::timestamptz end,
         case when s.by_lot then s.lot_ends else s.until::timestamptz end,
         case when s.by_lot then s.price_minor end,
         case when s.by_lot and s.lot_status = 'open' and s.ts < s.lot_ends then
                case when lead.customer_id is null then s.start_minor
                     when lead.customer_id = p_customer and not s.open_bids then lead.max_minor + 1
                     else s.price_minor + commerce.bid_step(s.price_minor) end
              end,
         case when s.by_lot then s.bid_count else 0 end,
         case when not s.by_lot or p_customer is null then null
              when lead.customer_id = p_customer then 'leading'
              when exists (select 1 from commerce.auction_bids mb
                            where mb.store_id = p_store and mb.lot_id = s.lot_id and mb.customer_id = p_customer and mb.removed_at is null) then 'outbid'
              end,
         case when s.by_lot then s.open_bids
              else coalesce((select bool_or(true) from commerce.pages pg
                              cross join lateral jsonb_path_query(pg.published, 'strict $.** ? (@.type == "showroom" && @.auction == true && @.bidding == "open")') o (value)
                              where pg.id = s.page_id), false) end
    from shown s
    left join commerce.auction_bids lead on lead.id = s.leader_bid_id and s.by_lot;
END;
$$;
--> statement-breakpoint

-- The bids of an open lot (D1062), newest first, as the work's page lists them: the amount, when, and the bidder's number on this lot (1 for
-- the first to bid, and so on), with `mine` for the asker's own. Nothing for a lot bid on with hidden limits: those are never shown.
CREATE FUNCTION commerce.auction_bid_list(p_store uuid, p_lot uuid, p_customer uuid)
    RETURNS TABLE(bidder integer, amount_minor bigint, placed_at timestamp with time zone, mine boolean)
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  with bids as (
    select b.customer_id, b.max_minor, b.placed_at, b.id
      from commerce.auction_bids b
      join commerce.auction_lots l on l.id = b.lot_id and l.store_id = p_store and l.open_bids
     where b.store_id = p_store and b.lot_id = p_lot and b.removed_at is null and b.customer_id is not null
  ), numbered as (
    select f.customer_id, row_number() over (order by f.first_at, f.customer_id)::integer as n
      from (select customer_id, min(placed_at) as first_at from bids group by customer_id) f
  )
  select n.n, b.max_minor, b.placed_at, coalesce(b.customer_id = p_customer, false)
    from bids b join numbered n on n.customer_id = b.customer_id
   order by b.placed_at desc, b.id desc
   limit 50
$$;
