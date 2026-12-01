-- D926 step 5: the VAT, OSS and IOSS reports group each document by the country whose VAT its order carries: the buyer's (orders.vat_country,
-- the international market) else the market's, which every order before D926 is. The output keeps its columns (market_code is that country).
-- Body as in the baseline, two lines changed.
CREATE OR REPLACE FUNCTION commerce.tax_document_groups(p_store uuid, p_from date, p_to date) RETURNS TABLE(doc_kind text, tax_date date, original_tax_date date, market_code text, market_in_eu boolean, currency text, main_currency text, fx_state text, fx_rate numeric, vat_kind text, buyer_type text, has_physical boolean, has_download boolean, has_service boolean, dispatch_country text, dispatch_source text, seller_country text, seller_oss_member_state text, seller_source text, rate numeric, basis text, standard_rate numeric, documents bigint, orders bigint, currency_orders bigint, kind_documents bigint, net_minor bigint, vat_minor bigint, gross_minor bigint, net_main_minor bigint, vat_main_minor bigint, gross_main_minor bigint)
    LANGUAGE plpgsql STABLE
    SET search_path TO ''
    AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  -- MATERIALIZED: the planner would otherwise fold this one-row query into every place `main.code` is read and call the function once per
  -- document and place (it took a second for five thousand documents).
  WITH main AS MATERIALIZED (
    SELECT commerce.main_currency(p_store) AS code
  ), prof AS MATERIALIZED (
    SELECT coalesce(nullif(btrim(p.dispatch_country), ''), s.country) AS dispatch,
           s.country::text AS country, p.oss_member_state::text AS oss_msi
      FROM commerce.stores s
      LEFT JOIN commerce.store_tax_profile p ON p.store_id = s.id
     WHERE s.id = p_store
  ), docs AS (
    SELECT 'invoice'::text AS doc_kind, i.supply_date AS tax_date, NULL::date AS original_tax_date, i.id AS doc_id, i.order_id,
           i.currency::text AS currency, i.vat_kind, i.snapshot AS snap, i.snapshot AS inv_snap
      FROM commerce.invoices i
     WHERE i.store_id = p_store AND i.supply_date >= p_from AND i.supply_date < p_to
    UNION ALL
    SELECT 'credit_note'::text, c.issued_on, i.supply_date, c.id, i.order_id,
           c.currency::text, i.vat_kind, c.snapshot, i.snapshot
      FROM commerce.credit_notes c
      JOIN commerce.invoices i ON i.store_id = c.store_id AND i.id = c.invoice_id
     WHERE c.store_id = p_store AND c.issued_on >= p_from AND c.issued_on < p_to
  ), parts AS (
    -- A snapshot is compressed in the table, and every `->` on it decompresses it again: each is opened once here, for the four
    -- parts the report needs (jsonb_to_record reads the object once), and everything below reads those small values.
    SELECT d.doc_kind, d.tax_date, d.original_tax_date, d.doc_id, d.order_id, d.currency, d.vat_kind,
           s.buckets, s."vatMain" AS vat_main, v.buyer, v.lines
      FROM docs d
     CROSS JOIN LATERAL jsonb_to_record(d.snap) AS s(buckets jsonb, "vatMain" jsonb)
     CROSS JOIN LATERAL jsonb_to_record(d.inv_snap) AS v(buyer jsonb, lines jsonb)
  ), per_currency AS (
    SELECT d.currency, count(DISTINCT d.order_id) AS n
      FROM parts d WHERE d.doc_kind = 'invoice' GROUP BY d.currency
  ), facts AS (
    SELECT d.*, coalesce(o.vat_country, o.market_code)::text AS market_code, coalesce(co.in_eu, false) AS market_in_eu,
           main.code AS main_currency,
           CASE
             WHEN d.currency = main.code THEN 'same'
             WHEN jsonb_typeof(d.vat_main -> 'fxRate') = 'number' AND d.vat_main ->> 'currency' = main.code THEN 'stored'
             ELSE 'missing'
           END AS fx_state,
           CASE
             WHEN d.currency <> main.code AND jsonb_typeof(d.vat_main -> 'fxRate') = 'number' AND d.vat_main ->> 'currency' = main.code
               THEN (d.vat_main ->> 'fxRate')::numeric
           END AS fx_rate,
           CASE WHEN d.buyer ->> 'type' = 'business' THEN 'business' ELSE 'consumer' END AS buyer_type,
           nullif(btrim(o.vat_treatment ->> 'dispatchCountry'), '') AS frozen_dispatch,
           -- The seller as the order froze it: both keys present (a JSON null is a fact, an absent key is an order from before D161).
           (o.vat_treatment -> 'sellerCountry' IS NOT NULL AND o.vat_treatment -> 'ossMemberState' IS NOT NULL) AS seller_frozen,
           nullif(btrim(o.vat_treatment ->> 'sellerCountry'), '') AS frozen_seller_country,
           nullif(btrim(o.vat_treatment ->> 'ossMemberState'), '') AS frozen_msi
      FROM parts d
      JOIN commerce.orders o ON o.store_id = p_store AND o.id = d.order_id
      LEFT JOIN commerce.countries co ON co.code = coalesce(o.vat_country, o.market_code)
      CROSS JOIN main
  ), lined AS (
    SELECT f.doc_kind, f.tax_date, f.original_tax_date, f.doc_id, f.order_id, f.currency, f.vat_kind, f.buckets, f.market_code, f.market_in_eu,
           f.main_currency, f.fx_state, f.fx_rate, f.buyer_type,
           k.has_physical, k.has_download, k.has_service,
           CASE WHEN f.seller_frozen THEN f.frozen_seller_country ELSE prof.country END AS seller_country,
           CASE WHEN f.seller_frozen THEN f.frozen_msi ELSE prof.oss_msi END AS seller_oss_member_state,
           CASE WHEN f.seller_frozen THEN 'order' ELSE 'profile' END AS seller_source,
           coalesce(f.frozen_dispatch, prof.dispatch) AS dispatch_country,
           CASE
             WHEN f.frozen_dispatch IS NOT NULL THEN 'order'
             WHEN prof.dispatch IS NOT NULL THEN 'profile'
             ELSE 'unknown'
           END AS dispatch_source
      FROM facts f
      LEFT JOIN prof ON true
     CROSS JOIN LATERAL (
       SELECT coalesce(bool_or(l ->> 'kind' IN ('goods', 'gift')), false) AS has_physical,
              coalesce(bool_or(l ->> 'kind' = 'download'), false) AS has_download,
              coalesce(bool_or(l ->> 'kind' IN ('service', 'booking')), false) AS has_service
         FROM jsonb_array_elements(f.lines) AS l
     ) k
  ), per_kind AS (
    SELECT l.doc_kind, l.currency, l.fx_state, count(DISTINCT l.doc_id) AS n
      FROM lined l GROUP BY l.doc_kind, l.currency, l.fx_state
  ), bucketed AS (
    SELECT l.*, (b ->> 'rate')::numeric AS rate, b ->> 'basis' AS basis,
           (b ->> 'netMinor')::bigint AS b_net, (b ->> 'vatMinor')::bigint AS b_vat, (b ->> 'grossMinor')::bigint AS b_gross
      FROM lined l
     CROSS JOIN LATERAL jsonb_array_elements(l.buckets) AS b
  ), converted AS (
    SELECT x.*,
           CASE x.fx_state WHEN 'same' THEN x.b_net WHEN 'stored' THEN commerce.convert_with(x.b_net, x.fx_rate) END AS m_net,
           CASE x.fx_state WHEN 'same' THEN x.b_vat WHEN 'stored' THEN commerce.convert_with(x.b_vat, x.fx_rate) END AS m_vat,
           CASE x.fx_state WHEN 'same' THEN x.b_gross WHEN 'stored' THEN commerce.convert_with(x.b_gross, x.fx_rate) END AS m_gross
      FROM bucketed x
  )
  SELECT x.doc_kind, x.tax_date, x.original_tax_date, x.market_code, x.market_in_eu, x.currency, x.main_currency, x.fx_state, x.fx_rate,
         x.vat_kind, x.buyer_type, x.has_physical, x.has_download, x.has_service, x.dispatch_country, x.dispatch_source,
         x.seller_country, x.seller_oss_member_state, x.seller_source, x.rate, x.basis,
         commerce.vat_rate(x.market_code::char(2), 'standard', (x.tax_date::timestamp + interval '12 hours') AT TIME ZONE 'UTC') AS standard_rate,
         count(DISTINCT x.doc_id)::bigint AS documents,
         CASE WHEN x.doc_kind = 'invoice' THEN count(DISTINCT x.order_id)::bigint ELSE 0::bigint END AS orders,
         coalesce(max(pc.n), 0)::bigint AS currency_orders,
         coalesce(max(pk.n), 0)::bigint AS kind_documents,
         coalesce(sum(x.b_net), 0)::bigint AS net_minor,
         coalesce(sum(x.b_vat), 0)::bigint AS vat_minor,
         coalesce(sum(x.b_gross), 0)::bigint AS gross_minor,
         sum(x.m_net)::bigint AS net_main_minor,
         sum(x.m_vat)::bigint AS vat_main_minor,
         sum(x.m_gross)::bigint AS gross_main_minor
    FROM converted x
    LEFT JOIN per_currency pc ON pc.currency = x.currency
    LEFT JOIN per_kind pk ON pk.doc_kind = x.doc_kind AND pk.currency = x.currency AND pk.fx_state = x.fx_state
   GROUP BY x.doc_kind, x.tax_date, x.original_tax_date, x.market_code, x.market_in_eu, x.currency, x.main_currency, x.fx_state, x.fx_rate,
            x.vat_kind, x.buyer_type, x.has_physical, x.has_download, x.has_service, x.dispatch_country, x.dispatch_source,
            x.seller_country, x.seller_oss_member_state, x.seller_source, x.rate, x.basis
   ORDER BY x.tax_date, x.doc_kind, x.market_code, x.currency, x.rate, x.basis;
END;
$$;
