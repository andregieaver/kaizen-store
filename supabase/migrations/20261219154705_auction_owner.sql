-- What a store's owner may do to an auction (D1062, docs/showroom.md S7.5), each under the lot's lock as a bid is taken:
-- take out a bid (one placed in error, or a bidder the owner will not sell to), after which the lot is worked out again from the bids
-- left; and cancel a lot whose bidding has not ended, after which nobody wins it: while its showroom still sells the work by auction,
-- the next bid starts a new lot at the work's price (bidding starts again), and once the work is out of the showroom it is held no more.
-- Neither touches a lot that is being settled or has ended: its order is the owner's to cancel as any order.
--
-- `commerce.take_out_bid()` answers: done (taken out, the lot worked out again), gone (no such bid in the store, or already taken
-- out), closed (its lot's bidding has ended).
CREATE FUNCTION commerce.take_out_bid(p_store uuid, p_bid uuid) RETURNS text
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
DECLARE
  v_lot uuid;
  v_status text;
BEGIN
  SELECT b.lot_id INTO v_lot FROM commerce.auction_bids b WHERE b.store_id = p_store AND b.id = p_bid AND b.removed_at IS NULL;
  IF NOT FOUND THEN
    RETURN 'gone';
  END IF;
  SELECT l.status INTO v_status FROM commerce.auction_lots l WHERE l.store_id = p_store AND l.id = v_lot FOR UPDATE;
  IF v_status IS DISTINCT FROM 'open' THEN
    RETURN 'closed';
  END IF;
  UPDATE commerce.auction_bids b SET removed_at = now() WHERE b.store_id = p_store AND b.id = p_bid AND b.removed_at IS NULL;
  IF NOT FOUND THEN
    RETURN 'gone';
  END IF;
  PERFORM commerce.replay_lot(v_lot);
  RETURN 'done';
END;
$$;

-- `commerce.cancel_lot()` answers: done (cancelled), gone (no such lot in the store), closed (its bidding has ended, or it was
-- cancelled already).
CREATE FUNCTION commerce.cancel_lot(p_store uuid, p_lot uuid) RETURNS text
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
DECLARE
  v_status text;
BEGIN
  SELECT l.status INTO v_status FROM commerce.auction_lots l WHERE l.store_id = p_store AND l.id = p_lot FOR UPDATE;
  IF NOT FOUND THEN
    RETURN 'gone';
  END IF;
  IF v_status <> 'open' THEN
    RETURN 'closed';
  END IF;
  UPDATE commerce.auction_lots l SET status = 'cancelled', updated_at = now() WHERE l.store_id = p_store AND l.id = p_lot;
  RETURN 'done';
END;
$$;

