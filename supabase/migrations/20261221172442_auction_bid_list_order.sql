-- An open lot's list of bids (D1062) keeps its order when two bids carry the same moment: the higher one is the later one, since an open
-- lot only takes a bid over what it stands at, and a bidder's number follows their first bid the same way. Until now two such bids were
-- listed, and their bidders numbered, in the order of their ids, which says nothing.
CREATE OR REPLACE FUNCTION commerce.auction_bid_list(p_store uuid, p_lot uuid, p_customer uuid)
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
    select f.customer_id, row_number() over (order by f.first_at, f.first_minor, f.customer_id)::integer as n
      from (select customer_id, min(placed_at) as first_at, min(max_minor) as first_minor from bids group by customer_id) f
  )
  select n.n, b.max_minor, b.placed_at, coalesce(b.customer_id = p_customer, false)
    from bids b join numbered n on n.customer_id = b.customer_id
   order by b.placed_at desc, b.max_minor desc, b.id desc
   limit 50
$$;
