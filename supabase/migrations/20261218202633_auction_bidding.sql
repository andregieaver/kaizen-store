-- A showroom sold by auction (D1055, docs/showroom.md step S7): what the database decides. A showroom that says so (`auction` beside an end
-- date and a category or tag) holds its works out of the cart for good; a work becomes a lot with its first bid; and a bid is taken under
-- the lot's own lock, so two bids never see the same state.

-- The dates of a page's showrooms, as before (D1053), and now whether the showroom sells by auction: `"auction": true` on a showroom that
-- says so and names its end. Every other showroom reads exactly as it did, so no page's kept dates change with this.
CREATE OR REPLACE FUNCTION commerce.page_buy_windows(p jsonb) RETURNS jsonb
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select jsonb_agg(w.win order by (w.win ->> 'block') collate "C")
    from (
      select distinct jsonb_build_object(
               'block', b.value ->> 'id',
               'categories', case when jsonb_typeof(b.value -> 'categories') = 'array' then b.value -> 'categories' else '[]'::jsonb end,
               'tags', case when jsonb_typeof(b.value -> 'tags') = 'array' then b.value -> 'tags' else '[]'::jsonb end,
               'opens', case when b.value ->> 'buyFrom' ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$' then b.value ->> 'buyFrom' end,
               'until', case when b.value ->> 'buyUntil' ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$' then b.value ->> 'buyUntil' end
             ) || case when b.value -> 'auction' = 'true'::jsonb and b.value ->> 'buyUntil' ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$'
                       then jsonb_build_object('auction', true) else '{}'::jsonb end as win
        from jsonb_path_query(p, 'strict $.** ? (@.type == "showroom")') as b(value)
    ) w
   where (w.win ->> 'opens' is not null or w.win ->> 'until' is not null)
     and (jsonb_array_length(w.win -> 'categories') > 0 or jsonb_array_length(w.win -> 'tags') > 0)
$$;
--> statement-breakpoint

-- The showrooms with dates that list each of `p_products` (D1053), one row a showroom and product: what `commerce.buying_dates()` worked out
-- inside itself until now, apart so that the auction's functions ask the same question. A showroom lists a product as its grid does
-- (`gridScope()`, `inTerms()`): in one of its categories or a category below it, and with one of its tags, a category or tag filled by rules
-- by its rules. Nothing for a store with no such page, after one look at a small index.
CREATE FUNCTION commerce.showroom_windows(p_store uuid, p_products uuid[]) RETURNS TABLE(product_id uuid, page_id uuid, opens text, until text, auction boolean)
    LANGUAGE plpgsql STABLE
    SET search_path TO ''
    SET jit TO 'off'
    AS $$
#variable_conflict use_column
BEGIN
  IF NOT EXISTS (SELECT 1 FROM commerce.pages pg WHERE pg.store_id = p_store AND pg.buy_windows IS NOT NULL AND pg.type <> 'variant') THEN
    RETURN;
  END IF;
  RETURN QUERY
  with recursive win as materialized (
    select pg.id as page_id, w.ord, w.value -> 'categories' as categories, w.value -> 'tags' as tags,
           w.value ->> 'opens' as opens, w.value ->> 'until' as until, coalesce(w.value -> 'auction' = 'true'::jsonb, false) as auction
      from commerce.pages pg
     cross join lateral jsonb_array_elements(pg.buy_windows) with ordinality as w (value, ord)
     where pg.store_id = p_store and pg.buy_windows is not null and pg.type <> 'variant'
  ), cat (page_id, ord, id, rules, depth) as (
    select win.page_id, win.ord, t.id, t.rules, 0
      from win
      join commerce.terms t on t.store_id = p_store and t.content_type = 'product' and t.kind = 'category' and win.categories ? t.id::text
    union all
    select cat.page_id, cat.ord, c.id, c.rules, cat.depth + 1
      from cat
      join commerce.terms c on c.store_id = p_store and c.content_type = 'product' and c.kind = 'category' and c.parent_id = cat.id
     where cat.depth < 10
  ), tag as (
    select win.page_id, win.ord, t.id, t.rules
      from win
      join commerce.terms t on t.store_id = p_store and t.content_type = 'product' and t.kind = 'tag' and win.tags ? t.id::text
  )
  select pr.id, win.page_id, win.opens, win.until, win.auction
    from win
   cross join (select distinct u.id from unnest(p_products) as u (id)) pr
   where (jsonb_array_length(win.categories) = 0 or exists (
            select 1 from cat
             where cat.page_id = win.page_id and cat.ord = win.ord
               and (exists (select 1 from commerce.product_terms pt where pt.store_id = p_store and pt.product_id = pr.id and pt.term_id = cat.id)
                    or (cat.rules is not null and commerce.product_matches_rules(p_store, pr.id, cat.rules)))))
     and (jsonb_array_length(win.tags) = 0 or exists (
            select 1 from tag
             where tag.page_id = win.page_id and tag.ord = win.ord
               and (exists (select 1 from commerce.product_terms pt where pt.store_id = p_store and pt.product_id = pr.id and pt.term_id = tag.id)
                    or (tag.rules is not null and commerce.product_matches_rules(p_store, pr.id, tag.rules)))));
END;
$$;
--> statement-breakpoint

-- The showroom that sells each of `p_products` by auction, as of `p_at` (a time written as the pages write theirs): the one whose bidding is
-- open, the first to end of them; else the next to open; else the last that ended. `turn` says which: 0 open, 1 still to open, 2 ended. No
-- row for a work that no showroom sells by auction.
CREATE FUNCTION commerce.auction_windows(p_store uuid, p_products uuid[], p_at text) RETURNS TABLE(product_id uuid, page_id uuid, opens text, until text, turn integer)
    LANGUAGE sql STABLE
    SET search_path TO ''
    SET jit TO 'off'
    AS $$
  select distinct on (w.product_id) w.product_id, w.page_id, w.opens, w.until, t.turn
    from commerce.showroom_windows(p_store, p_products) w
   cross join lateral (
     select case when p_at collate "C" >= w.until collate "C" then 2 when w.opens collate "C" > p_at collate "C" then 1 else 0 end as turn
   ) t
   where w.auction
   order by w.product_id, t.turn, (case t.turn when 0 then w.until when 1 then w.opens end) collate "C", w.until collate "C" desc
$$;
--> statement-breakpoint

-- Whether products can be bought now (D1053), as before for a showroom with dates, and now never for a work on auction (D1055): one a
-- showroom sells by auction, before, during and after its dates, and one whose lot still holds it (open, being settled, or waiting for its
-- winner's payment) whatever became of the page. Such a work says no dates here: `commerce.auction_state()` says what it stands at. A store
-- with no showroom with dates and no lot that holds a work (nearly every store) is answered after two looks at two small indexes.
CREATE OR REPLACE FUNCTION commerce.buying_dates(p_store uuid, p_products uuid[]) RETURNS TABLE(product_id uuid, open boolean, opens text, until text)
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
  with said as (
    select w.product_id, w.opens collate "C" as opens, w.until collate "C" as until, w.auction, n.at,
           not w.auction and (w.opens is null or w.opens <= n.at) and (w.until is null or n.at < w.until) as open
      from commerce.showroom_windows(p_store, p_products) w
     cross join (select to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') collate "C" as at) n
    union all
    select l.product_id, null, null, true, null, false
      from commerce.auction_lots l
     where l.store_id = p_store and l.product_id = any (p_products) and l.status in ('open', 'settling', 'unpaid')
  )
  select s.product_id,
         bool_or(s.open) and not bool_or(s.auction),
         case when bool_or(s.auction) then null else min(s.opens) filter (where s.opens > s.at) end,
         case when bool_or(s.auction) or bool_or(s.open and s.until is null) then null else max(s.until) filter (where s.open) end
    from said s
   group by s.product_id;
END;
$$;
--> statement-breakpoint

-- How far a bid must raise what a work stands at, in the currency's smallest unit: the largest of 1, 2 or 5 times a power of ten that is at
-- most a twentieth of it, and never less than 1 (100 kr at 3 000 kr, 2 000 kr at 50 000 kr).
CREATE FUNCTION commerce.bid_step(p_minor bigint) RETURNS bigint
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select greatest(1, (
    select max(s.step)
      from (select (m.times * power(10::numeric, k.exponent))::bigint as step
              from unnest(array[1, 2, 5]) as m (times)
             cross join generate_series(0, 16) as k (exponent)) s
     where s.step * 20 <= p_minor))
$$;
--> statement-breakpoint

-- Works a lot out again from the bids it holds, in the order they came: who leads, what the work stands at, and how many bids raised it or
-- tried to. Its caller holds the lot's lock. The first bidder leads at the start. A bidder who offers more than the leader's limit leads, at
-- one step over that limit or at their own limit if that is less. One who offers less, or the same, leaves the leader in place, at one step
-- over the new offer or at the leader's limit if that is less: the earlier of two equal limits wins. A leader who raises their own limit
-- changes nothing anyone sees. A bid taken out, or one whose bidder is gone, is passed over.
CREATE FUNCTION commerce.replay_lot(p_lot uuid) RETURNS void
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
DECLARE
  v_price bigint;
  v_leader uuid;
  v_leader_customer uuid;
  v_leader_max bigint;
  v_count integer := 0;
  b record;
BEGIN
  SELECT l.start_minor INTO v_price FROM commerce.auction_lots l WHERE l.id = p_lot;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  FOR b IN
    SELECT x.id, x.customer_id, x.max_minor FROM commerce.auction_bids x
     WHERE x.lot_id = p_lot AND x.removed_at IS NULL AND x.customer_id IS NOT NULL
     ORDER BY x.placed_at, x.id
  LOOP
    IF v_leader IS NULL THEN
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

-- Takes a bid: `p_max` is the most `p_customer` says they will pay for the work, in the smallest unit of `p_currency`. Its caller has made
-- sure the shopper may buy the work as the store sells it in `p_market`, and says which variant that is and what it costs there (`p_start`),
-- which the first bid makes the lot's start. The answer's `outcome`:
--   none     no showroom sells the work by auction      soon   its bidding has not opened      over   its bidding has ended
--   market   its bids are taken in another country (the store's own, for a first bid; the lot's after)
--   low      the bid is under `min_minor`, the least that is taken now
--   leading  the bid leads      outbid   it was taken, and the leader's limit is higher      raised   the leader raised their own limit
-- With a bid taken it says what the work stands at, the least the next bid must be, when the lot ends and how many bids it has; `outbid` is the
-- customer who led until this bid, for the email that says so. A bid that comes within the lot's last `soft_seconds` moves its end that far
-- from the bid. The lot is locked from the first line, and the bid's time is read after the lock is held, so bids are judged in the order
-- they are let in. A call with no bidder, a first bid with no price to start at, or a variant that is not the work's is its caller's
-- mistake and raises.
CREATE FUNCTION commerce.place_bid(p_store uuid, p_product uuid, p_variant uuid, p_market text, p_currency text, p_start bigint, p_customer uuid, p_max bigint)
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
    INSERT INTO commerce.auction_lots (store_id, product_id, variant_id, page_id, market_code, currency, start_minor, price_minor, soft_seconds, ends_at)
    VALUES (p_store, p_product, p_variant, v_win.page_id, p_market, p_currency, p_start, p_start, 180, v_win.until::timestamptz)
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

-- What each of `p_products` on auction stands at, for the page that shows it. It answers for the works `commerce.buying_dates()` holds as
-- on auction and no other: one a showroom sells by auction, or one whose lot still holds it. A lot that holds its work says the lot's own.
-- A finished lot says its result while the showroom's bidding stays ended (the lot of that bidding: one that ended after it opened), and
-- gives way once a showroom's bidding is open or still to come: the work is up again. `status`:
--   soon     a showroom will sell it by auction, and its bidding has not opened      live   bids are taken
--   closing  its lot has ended and is being settled, or waits for its winner to pay   sold   its winner has paid
--   over     its bidding ended with no sale
-- `price_minor` is what a lot stands at (none before a first bid: the work's own price is where it starts), `min_minor` the least the next bid
-- must be, `opens_at` when bidding opens (said only until it has), and `mine` what `p_customer` is to the lot: `leading`, `outbid` (they
-- bid, and someone else leads), or nothing. Nobody's name leaves here, and no limit but the asker's own (a leader's `min_minor` is one over theirs).
CREATE FUNCTION commerce.auction_state(p_store uuid, p_products uuid[], p_customer uuid)
    RETURNS TABLE(product_id uuid, lot_id uuid, status text, market_code text, currency text, opens_at timestamp with time zone,
                  ends_at timestamp with time zone, price_minor bigint, min_minor bigint, bid_count integer, mine text)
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
    select distinct on (l.product_id) l.id, l.product_id, l.status, l.market_code, l.currency, l.start_minor, l.price_minor, l.ends_at, l.bid_count, l.leader_bid_id
      from commerce.auction_lots l
     where l.store_id = p_store and l.product_id in (select pr.id from pr)
     order by l.product_id, (l.status in ('open', 'settling', 'unpaid')) desc, l.created_at desc
  ), win as (
    select w.product_id, w.opens, w.until, w.turn
      from at
     cross join lateral commerce.auction_windows(p_store, p_products, at.txt) w
  ), shown as (
    select pr.id as product_id, lot.id as lot_id, lot.status as lot_status, lot.market_code, lot.currency, lot.start_minor, lot.price_minor, lot.ends_at as lot_ends,
           lot.bid_count, lot.leader_bid_id, win.opens, win.until, win.turn, at.ts,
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
                     when lead.customer_id = p_customer then lead.max_minor + 1
                     else s.price_minor + commerce.bid_step(s.price_minor) end
              end,
         case when s.by_lot then s.bid_count else 0 end,
         case when not s.by_lot or p_customer is null then null
              when lead.customer_id = p_customer then 'leading'
              when exists (select 1 from commerce.auction_bids mb
                            where mb.store_id = p_store and mb.lot_id = s.lot_id and mb.customer_id = p_customer and mb.removed_at is null) then 'outbid'
              end
    from shown s
    left join commerce.auction_bids lead on lead.id = s.leader_bid_id and s.by_lot;
END;
$$;
--> statement-breakpoint

-- A bidder's account is erased (or the owner deletes the customer): each of their bids keeps its row with nobody on it, and a lot that is
-- still open is worked out again without them. A lot that has ended keeps its result: its winner's order is the sale's record. Says how many
-- lots they had bid on.
CREATE FUNCTION commerce.forget_bidder(p_store uuid, p_customer uuid) RETURNS integer
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
DECLARE
  v_lot uuid;
  v_status text;
  v_lots integer := 0;
BEGIN
  FOR v_lot IN
    SELECT DISTINCT b.lot_id FROM commerce.auction_bids b WHERE b.store_id = p_store AND b.customer_id = p_customer ORDER BY b.lot_id
  LOOP
    SELECT l.status INTO v_status FROM commerce.auction_lots l WHERE l.id = v_lot FOR UPDATE;
    UPDATE commerce.auction_bids b SET customer_id = NULL, removed_at = coalesce(b.removed_at, now())
     WHERE b.store_id = p_store AND b.lot_id = v_lot AND b.customer_id = p_customer;
    IF v_status = 'open' THEN
      PERFORM commerce.replay_lot(v_lot);
    END IF;
    v_lots := v_lots + 1;
  END LOOP;
  RETURN v_lots;
END;
$$;
--> statement-breakpoint

-- Two accounts of one person are made one (the owner merges customers): the bids of `p_from` become `p_to`'s, and a lot that is still open is
-- worked out again, since nobody bids against themself. Says how many lots they had bid on.
CREATE FUNCTION commerce.move_bidder(p_store uuid, p_from uuid, p_to uuid) RETURNS integer
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
DECLARE
  v_lot uuid;
  v_status text;
  v_lots integer := 0;
BEGIN
  FOR v_lot IN
    SELECT DISTINCT b.lot_id FROM commerce.auction_bids b WHERE b.store_id = p_store AND b.customer_id = p_from ORDER BY b.lot_id
  LOOP
    SELECT l.status INTO v_status FROM commerce.auction_lots l WHERE l.id = v_lot FOR UPDATE;
    UPDATE commerce.auction_bids b SET customer_id = p_to WHERE b.store_id = p_store AND b.lot_id = v_lot AND b.customer_id = p_from;
    IF v_status = 'open' THEN
      PERFORM commerce.replay_lot(v_lot);
    END IF;
    v_lots := v_lots + 1;
  END LOOP;
  RETURN v_lots;
END;
$$;
