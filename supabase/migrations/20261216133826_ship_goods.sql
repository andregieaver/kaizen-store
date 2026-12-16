-- Ship goods (D1025): a store feature, needing the shop, that holds everything about sending goods by post (shipping rates, pickup, local
-- delivery, carriers, parcels and customs). Every store that sells today keeps sending: it is switched on wherever the shop is kept on, so
-- nothing changes until an owner switches it off on the Features page, which refuses while a product is sent by post or a paid order has
-- goods still to send. Subscription boxes are delivered, so they need it too.
UPDATE commerce.stores SET features = array_append(features, 'shipping') WHERE 'shop' = ANY (features) AND NOT ('shipping' = ANY (features));
--> statement-breakpoint
CREATE OR REPLACE FUNCTION commerce.feature_needs(p_feature text) RETURNS text[]
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  SELECT CASE p_feature
    WHEN 'shop' THEN '{}'::text[]
    WHEN 'countries' THEN '{}'::text[]
    WHEN 'languages' THEN '{}'::text[]
    WHEN 'sales' THEN '{}'::text[]
    WHEN 'projects' THEN '{}'::text[]
    WHEN 'courses' THEN '{}'::text[]
    WHEN 'referrals' THEN array['shop', 'bonus']
    WHEN 'boxes' THEN array['shop', 'shipping']
    ELSE array['shop']
  END
$$;
