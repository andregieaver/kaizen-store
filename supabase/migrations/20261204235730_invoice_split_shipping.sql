-- D935 step 2b: the invoice of an order whose shipping was split among the goods' rates has a VAT bucket per part, and its shipping
-- carries the parts. Body as in 20261201142706_vat_country_readers, with the split added; an order with one shipping rate is unchanged.
CREATE OR REPLACE FUNCTION commerce.build_invoice_snapshot(p_order uuid, p_issued_on date, p_supply_date date) RETURNS jsonb
    LANGUAGE plpgsql STABLE
    SET search_path TO ''
    AS $$
DECLARE
  o commerce.orders%ROWTYPE;
  st commerce.stores%ROWTYPE;
  prof record;
  cfg commerce.invoice_settings%ROWTYPE;
  v_have boolean;
  v_tz text;
  rc boolean;
  v_lines jsonb;
  v_deferred jsonb;
  v_lines_total bigint;
  v_lines_tax bigint;
  v_physical boolean;
  v_rounded boolean;
  v_ship_gross bigint;
  v_ship_vat bigint;
  v_ship_net bigint;
  v_ship_rate numeric;
  v_ship_list bigint;
  v_ship jsonb;
  v_parts jsonb;
  v_buckets jsonb;
  v_net bigint;
  v_vat bigint;
  v_gross bigint;
  v_code bigint;
  v_discounts jsonb;
  v_exempt boolean;
  v_statements jsonb;
  v_seller_vat text;
  v_buyer_vat text;
  v_home text;
  v_fx numeric;
  v_vat_home jsonb := NULL;
  v_vat_main jsonb := NULL;
  v_main text;
  v_payments jsonb;
  v_terms jsonb := NULL;
  v_settled bigint := 0;
  v_cards bigint := 0;
  v_cards_last4 jsonb := '[]'::jsonb;
  v_settled_from jsonb := NULL;
  v_online bigint;
  v_provider text;
  v_notes jsonb;
  v_b jsonb;
  v_billing jsonb;
  v_shipping_addr jsonb;
  v_pick jsonb;
  v_complete boolean;
  v_place jsonb;
BEGIN
  SELECT * INTO o FROM commerce.orders WHERE id = p_order;
  SELECT * INTO st FROM commerce.stores WHERE id = o.store_id;
  SELECT * INTO prof FROM commerce.store_tax_profile WHERE store_id = o.store_id;
  v_have := FOUND;
  SELECT * INTO cfg FROM commerce.invoice_settings WHERE store_id = o.store_id;
  v_tz := st.time_zone;
  rc := o.vat_kind = 'reverse_charge';

  -- Lines.
  WITH base AS (
    SELECT ol.ctid AS ord, ol.id, ol.sku, ol.title, ol.quantity, ol.unit_price_minor, ol.total_minor, ol.tax_minor, ol.tax_rate,
           ol.delivery, ol.gift, ol.booked_count, p.vat_category, bk.starts_at, bk.ends_at,
           (ol.selling_plan_id IS NOT NULL AND ol.unit_price_minor = 0 AND ol.total_minor = 0 AND NOT ol.gift) AS deferred
      FROM commerce.order_lines ol
      LEFT JOIN commerce.product_variants v ON v.store_id = ol.store_id AND v.id = ol.variant_id
      LEFT JOIN commerce.products p ON p.store_id = v.store_id AND p.id = v.product_id
      LEFT JOIN LATERAL (
        SELECT b.starts_at, b.ends_at FROM commerce.bookings b
         WHERE b.store_id = ol.store_id AND b.order_line_id = ol.id ORDER BY b.starts_at LIMIT 1
      ) bk ON true
     WHERE ol.store_id = o.store_id AND ol.order_id = o.id
  ), c1 AS (
    SELECT base.*,
           CASE WHEN rc THEN 0 ELSE tax_minor END AS vat,
           total_minor - CASE WHEN rc THEN 0 ELSE tax_minor END AS net
      FROM base
  ), c2 AS (
    SELECT c1.*,
           greatest(unit_price_minor * quantity - commerce.vat_incl(unit_price_minor * quantity, tax_rate), net) AS list_net
      FROM c1
  ), c3 AS (
    SELECT c2.*, (2 * list_net + quantity) / (2 * quantity::bigint) AS unit_net FROM c2
  )
  SELECT
    coalesce(jsonb_agg(jsonb_build_object(
      'lineId', id, 'sku', sku, 'title', title,
      'kind', CASE WHEN gift THEN 'gift' WHEN sku = 'SIGNUP-FEE' THEN 'fee' WHEN starts_at IS NOT NULL THEN 'booking'
                   WHEN delivery = 'digital' THEN 'download' WHEN delivery = 'service' THEN 'service' ELSE 'goods' END,
      'quantity', quantity, 'listNetMinor', list_net, 'discountNetMinor', list_net - net, 'netMinor', net,
      'vatRate', CASE WHEN rc THEN 0 ELSE tax_rate END,
      'basis', CASE WHEN rc THEN 'reverse_charge' WHEN vat_category = 'exempt' THEN 'exempt' ELSE 'standard' END,
      'vatMinor', vat, 'grossMinor', total_minor, 'unitNetMinor', unit_net,
      'serviceDate', CASE WHEN starts_at IS NOT NULL THEN to_char(starts_at AT TIME ZONE v_tz, 'YYYY-MM-DD') END,
      'service', CASE WHEN starts_at IS NOT NULL THEN jsonb_build_object(
          'startsAt', to_char(starts_at AT TIME ZONE v_tz, 'YYYY-MM-DD"T"HH24:MI'),
          'endsAt', to_char(ends_at AT TIME ZONE v_tz, 'YYYY-MM-DD"T"HH24:MI'), 'count', booked_count) END,
      'wouldHaveRate', CASE WHEN rc THEN tax_rate END
    ) || CASE WHEN vat_category = 'voucher' THEN '{"voucher": true}'::jsonb ELSE '{}'::jsonb END ORDER BY ord) FILTER (WHERE NOT deferred), '[]'::jsonb),
    coalesce(jsonb_agg(jsonb_build_object('lineId', id, 'title', title, 'grossMinor', NULL::bigint) ORDER BY ord) FILTER (WHERE deferred), '[]'::jsonb),
    coalesce(sum(total_minor), 0)::bigint, coalesce(sum(tax_minor), 0)::bigint,
    coalesce(bool_or(delivery = 'physical'), false),
    coalesce(bool_or(unit_net * quantity <> list_net) FILTER (WHERE NOT deferred), false)
    INTO v_lines, v_deferred, v_lines_total, v_lines_tax, v_physical, v_rounded
    FROM c3;

  -- Shipping: what the shopper paid for delivery after any discount and relief is the rest of the order's total.
  v_ship_gross := o.total_minor - v_lines_total;
  v_ship_vat := CASE WHEN rc THEN 0 ELSE o.tax_minor - v_lines_tax END;
  v_ship_net := v_ship_gross - v_ship_vat;
  v_ship_rate := coalesce(o.shipping_tax_rate, CASE WHEN o.shipping_minor > 0 THEN commerce.vat_rate(coalesce(o.vat_country, o.market_code), 'standard', o.placed_at) END, 0);
  v_ship_list := greatest(o.shipping_minor - commerce.vat_incl(o.shipping_minor, v_ship_rate), v_ship_net);
  -- A shipping split among the goods' rates (D935): a part per rate, when the order's parts carry exactly what was paid for delivery
  -- and its VAT. The shipping's rate is the largest part's, and its net before the shipping discount keeps the net's share of what was paid.
  IF NOT rc AND jsonb_typeof(o.shipping_vat_parts) = 'array' AND v_ship_gross > 0
     AND (SELECT sum((p ->> 'grossMinor')::bigint) FROM jsonb_array_elements(o.shipping_vat_parts) AS p) = v_ship_gross
     AND (SELECT sum((p ->> 'taxMinor')::bigint) FROM jsonb_array_elements(o.shipping_vat_parts) AS p) = v_ship_vat THEN
    SELECT jsonb_agg(jsonb_build_object(
             'vatRate', (p ->> 'rate')::numeric, 'netMinor', (p ->> 'grossMinor')::bigint - (p ->> 'taxMinor')::bigint,
             'vatMinor', (p ->> 'taxMinor')::bigint, 'grossMinor', (p ->> 'grossMinor')::bigint) ORDER BY n)
      INTO v_parts FROM jsonb_array_elements(o.shipping_vat_parts) WITH ORDINALITY AS t(p, n);
    v_ship_rate := (v_parts -> 0 ->> 'vatRate')::numeric;
    v_ship_list := greatest(round(o.shipping_minor::numeric * v_ship_net / v_ship_gross)::bigint, v_ship_net);
  END IF;
  IF o.shipping_minor = 0 AND v_ship_gross = 0 THEN
    v_ship := NULL;
  ELSE
    v_ship := jsonb_build_object(
      'label', commerce.nz(o.delivery ->> 'label'), 'netBeforeMinor', v_ship_list, 'discountNetMinor', v_ship_list - v_ship_net,
      'netMinor', v_ship_net, 'vatRate', CASE WHEN rc THEN 0 ELSE v_ship_rate END,
      'basis', CASE WHEN rc THEN 'reverse_charge' ELSE 'standard' END, 'vatMinor', v_ship_vat, 'grossMinor', v_ship_gross,
      'wouldHaveRate', CASE WHEN rc THEN v_ship_rate END)
      || CASE WHEN v_parts IS NOT NULL THEN jsonb_build_object('parts', v_parts) ELSE '{}'::jsonb END;
  END IF;

  -- The VAT per rate: one bucket per rate and basis, highest rate first.
  SELECT coalesce(jsonb_agg(jsonb_build_object('rate', rate, 'basis', basis, 'netMinor', n, 'vatMinor', v, 'grossMinor', g) ORDER BY rate DESC, basis), '[]'::jsonb)
    INTO v_buckets
    FROM (
      SELECT rate, basis, sum(n)::bigint AS n, sum(v)::bigint AS v, sum(g)::bigint AS g FROM (
        SELECT (l ->> 'vatRate')::numeric AS rate, l ->> 'basis' AS basis, (l ->> 'netMinor')::bigint AS n, (l ->> 'vatMinor')::bigint AS v, (l ->> 'grossMinor')::bigint AS g
          FROM jsonb_array_elements(v_lines) AS l
        UNION ALL
        SELECT (v_ship ->> 'vatRate')::numeric, v_ship ->> 'basis', (v_ship ->> 'netMinor')::bigint, (v_ship ->> 'vatMinor')::bigint, (v_ship ->> 'grossMinor')::bigint
         WHERE v_ship IS NOT NULL AND v_parts IS NULL
        UNION ALL
        SELECT (p ->> 'vatRate')::numeric, 'standard', (p ->> 'netMinor')::bigint, (p ->> 'vatMinor')::bigint, (p ->> 'grossMinor')::bigint
          FROM jsonb_array_elements(coalesce(v_parts, '[]'::jsonb)) AS p
      ) x GROUP BY rate, basis HAVING sum(n) <> 0 OR sum(v) <> 0 OR sum(g) <> 0
    ) y;
  SELECT coalesce(sum((b ->> 'netMinor')::bigint), 0), coalesce(sum((b ->> 'vatMinor')::bigint), 0), coalesce(sum((b ->> 'grossMinor')::bigint), 0),
         coalesce(bool_or(b ->> 'basis' = 'exempt'), false)
    INTO v_net, v_vat, v_gross, v_exempt FROM jsonb_array_elements(v_buckets) AS b;

  -- The discounts as the shopper saw them (VAT-inclusive, informational); the code's is what is left of the order's.
  v_code := o.discount_minor - o.member_discount_minor - o.campaign_discount_minor - o.credit_minor - o.referral_discount_minor - o.vat_relief_minor - o.staff_discount_minor;
  SELECT coalesce(jsonb_agg(jsonb_build_object('kind', k, 'label', lbl, 'grossMinor', amt) ORDER BY ord), '[]'::jsonb) INTO v_discounts
    FROM (VALUES
      (1, 'campaign', commerce.nz(o.campaign_label), o.campaign_discount_minor),
      (2, 'member', commerce.nz(o.member_label), o.member_discount_minor),
      (3, 'welcome', NULL::text, o.referral_discount_minor),
      (4, 'code', commerce.nz(o.discount_code), v_code),
      (5, 'staff', commerce.nz(o.staff_discount_label), o.staff_discount_minor),
      (6, 'credit', NULL::text, o.credit_minor)
    ) AS d(ord, k, lbl, amt) WHERE amt > 0;

  -- The treatment is the order's, frozen when it was placed; the invoice never decides VAT.
  v_seller_vat := commerce.invoice_seller_vat(p_order);
  v_buyer_vat := CASE WHEN rc THEN commerce.nz(o.vat_treatment ->> 'buyerVatNumber') END;
  SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY ord), '[]'::jsonb) INTO v_statements
    FROM (VALUES
      (1, 'reverse_charge', rc),
      (2, 'ioss', o.vat_kind = 'ioss'),
      (3, 'not_registered', v_have AND NOT coalesce(prof.vat_registered, false)),
      (4, 'exempt', v_exempt)
    ) AS t(ord, s, cond) WHERE cond;

  -- The VAT in the seller's currency (Directive Art. 230), and in the store's main currency for the reports.
  SELECT c.currency::text INTO v_home FROM commerce.countries c WHERE c.code = st.country;
  IF v_vat > 0 AND commerce.home_vat_required(st.country::text, o.currency::text, v_home) THEN
    v_fx := commerce.fx_factor(o.store_id, o.currency::text, v_home);
    IF v_fx IS NOT NULL THEN
      v_vat_home := jsonb_build_object(
        'currency', v_home,
        'vatMinor', (SELECT coalesce(sum(commerce.convert_with((b ->> 'vatMinor')::bigint, v_fx)), 0) FROM jsonb_array_elements(v_buckets) AS b),
        'fxRate', v_fx, 'asOf', to_char(commerce.fx_as_of(o.store_id, o.currency::text, v_home), 'YYYY-MM-DD'),
        'source', CASE WHEN st.rates_auto THEN 'ecb_auto' ELSE 'owner' END);
    END IF;
  END IF;
  v_main := commerce.main_currency(o.store_id);
  IF o.currency::text = v_main THEN
    v_vat_main := jsonb_build_object('currency', v_main, 'vatMinor', v_vat, 'fxRate', NULL::numeric);
  ELSE
    v_fx := commerce.fx_factor(o.store_id, o.currency::text, v_main);
    IF v_fx IS NOT NULL THEN
      v_vat_main := jsonb_build_object(
        'currency', v_main,
        'vatMinor', (SELECT coalesce(sum(commerce.convert_with((b ->> 'vatMinor')::bigint, v_fx)), 0) FROM jsonb_array_elements(v_buckets) AS b),
        'fxRate', v_fx);
    END IF;
  END IF;

  -- Payment: what was paid online and what is left for the venue.
  v_online := o.total_minor - o.balance_minor;
  -- Exchanges (D239): the part paid with the credit of a return, named by the return and its order; the rest is paid online or outside.
  SELECT coalesce(sum(p.amount_minor), 0) INTO v_settled FROM commerce.payments p
   WHERE p.store_id = o.store_id AND p.order_id = o.id AND p.provider = 'exchange' AND p.status NOT IN ('failed', 'cancelled');
  IF v_settled > 0 THEN
    SELECT jsonb_build_object('returnNumber', rt.number, 'orderNumber', oo.number) INTO v_settled_from
      FROM commerce.return_exchanges x
      JOIN commerce.returns rt ON rt.store_id = x.store_id AND rt.id = x.return_id
      JOIN commerce.orders oo ON oo.store_id = x.store_id AND oo.id = x.order_id
     WHERE x.store_id = o.store_id AND x.id = o.exchange_id;
    v_online := v_online - v_settled;
  END IF;
  -- Gift cards (D300 F3): the part they paid, named by each card's last four; the rest is paid online or outside.
  SELECT coalesce(sum(p.amount_minor), 0), coalesce(jsonb_agg(g.last4 ORDER BY p.created_at, p.id), '[]'::jsonb) INTO v_cards, v_cards_last4
    FROM commerce.payments p JOIN commerce.gift_cards g ON g.store_id = p.store_id AND g.id = p.gift_card_id
   WHERE p.store_id = o.store_id AND p.order_id = o.id AND p.provider = 'gift_card' AND p.status NOT IN ('failed', 'cancelled');
  v_online := v_online - v_cards;
  SELECT p.provider INTO v_provider FROM commerce.payments p
   WHERE p.store_id = o.store_id AND p.order_id = o.id AND p.provider NOT IN ('venue', 'exchange', 'terms', 'gift_card') AND p.status NOT IN ('failed', 'cancelled')
   ORDER BY p.created_at, p.id LIMIT 1;
  v_provider := coalesce(v_provider, 'stripe');
  -- Payment terms (D293): the balance of an order bought on terms is due by its day, not left for a venue.
  SELECT jsonb_build_object('dueOn', to_char(t.due_on, 'YYYY-MM-DD'), 'terms', t.terms) INTO v_terms
    FROM commerce.order_payment_terms t WHERE t.store_id = o.store_id AND t.order_id = o.id;
  SELECT coalesce(jsonb_agg(x ORDER BY ord), '[]'::jsonb) INTO v_payments FROM (
    SELECT 0 AS ord, jsonb_build_object('kind', 'settled_by_return', 'amountMinor', v_settled, 'provider', 'exchange',
      'returnNumber', v_settled_from ->> 'returnNumber', 'orderNumber', v_settled_from ->> 'orderNumber') AS x WHERE v_settled > 0
    UNION ALL
    SELECT 0, jsonb_build_object('kind', 'paid_gift_card', 'amountMinor', v_cards, 'provider', 'gift_card', 'cards', v_cards_last4) WHERE v_cards > 0
    UNION ALL
    SELECT 1 AS ord, CASE WHEN v_provider = 'manual' THEN jsonb_build_object('kind', 'paid_outside', 'amountMinor', v_online, 'provider', 'manual',
      'method', (SELECT p.method FROM commerce.payments p WHERE p.store_id = o.store_id AND p.order_id = o.id AND p.provider = 'manual' AND p.status NOT IN ('failed', 'cancelled') ORDER BY p.created_at, p.id LIMIT 1))
      ELSE jsonb_build_object('kind', 'paid_online', 'amountMinor', v_online, 'provider', v_provider) END AS x WHERE v_online > 0
    UNION ALL
    SELECT 2, CASE WHEN v_terms IS NOT NULL
                   THEN jsonb_build_object('kind', 'due', 'amountMinor', o.balance_minor, 'provider', 'terms', 'dueOn', v_terms ->> 'dueOn', 'terms', v_terms ->> 'terms')
                   ELSE jsonb_build_object('kind', 'pay_at_venue', 'amountMinor', o.balance_minor, 'provider', 'venue') END
     WHERE o.balance_minor > 0
  ) pp;

  -- The buyer: the billing address if it has a street line, else the shipping address, else only the name, the email and the market's country.
  v_billing := coalesce(o.billing_address, '{}'::jsonb);
  v_shipping_addr := coalesce(o.shipping_address, '{}'::jsonb);
  v_pick := CASE WHEN commerce.nz(v_billing ->> 'line1') IS NOT NULL THEN v_billing
                 WHEN commerce.nz(v_shipping_addr ->> 'line1') IS NOT NULL THEN v_shipping_addr END;
  v_complete := v_pick IS NOT NULL;
  v_b := jsonb_build_object(
    'type', CASE WHEN commerce.nz(o.company_name) IS NOT NULL THEN 'business' ELSE 'consumer' END,
    'name', coalesce(commerce.nz(v_pick ->> 'name'), commerce.nz(v_billing ->> 'name'), commerce.nz(v_shipping_addr ->> 'name')),
    'company', commerce.nz(o.company_name), 'organisationNumber', commerce.nz(o.organisation_number), 'vatNumber', v_buyer_vat,
    'address', CASE WHEN v_complete THEN jsonb_build_object(
        'line1', commerce.nz(v_pick ->> 'line1'), 'line2', commerce.nz(v_pick ->> 'line2'), 'postalCode', commerce.nz(v_pick ->> 'postalCode'),
        'city', commerce.nz(v_pick ->> 'city'), 'country', coalesce(commerce.nz(v_pick ->> 'country'), o.market_code::text))
      ELSE jsonb_build_object('line1', NULL::text, 'line2', NULL::text, 'postalCode', NULL::text, 'city', NULL::text,
        'country', coalesce(commerce.nz(v_billing ->> 'country'), commerce.nz(v_shipping_addr ->> 'country'), o.market_code::text)) END,
    'email', o.email, 'complete', v_complete);

  v_place := CASE WHEN v_physical AND (commerce.nz(v_shipping_addr ->> 'city') IS NOT NULL OR commerce.nz(v_shipping_addr ->> 'country') IS NOT NULL)
    THEN jsonb_build_object('city', commerce.nz(v_shipping_addr ->> 'city'), 'country', coalesce(commerce.nz(v_shipping_addr ->> 'country'), o.market_code::text)) END;

  SELECT coalesce(jsonb_agg(n ORDER BY ord), '[]'::jsonb) INTO v_notes FROM (VALUES
    (1, 'buyer_incomplete', NOT v_complete),
    (2, 'unit_price_rounded', v_rounded),
    (3, 'trial_deferred', jsonb_array_length(v_deferred) > 0)
  ) AS t(ord, n, cond) WHERE cond;

  RETURN jsonb_build_object(
    'version', 1, 'documentType', 'invoice', 'issuedOn', to_char(p_issued_on, 'YYYY-MM-DD'), 'supplyDate', to_char(p_supply_date, 'YYYY-MM-DD'),
    'locale', o.locale, 'language', commerce.doc_language(o.locale), 'currency', o.currency,
    'seller', jsonb_build_object(
      'legalName', commerce.nz(st.legal_name), 'organisationNumber', commerce.nz(st.organisation_number),
      'vatRegistered', CASE WHEN v_have THEN prof.vat_registered ELSE false END, 'vatNumber', v_seller_vat,
      'address', commerce.nz(st.postal_address), 'country', st.country, 'email', commerce.nz(st.contact_email),
      'footerNote', commerce.nz(cfg.footer_note)),
    'buyer', v_b,
    'order', jsonb_build_object(
      'number', o.number, 'placedOn', to_char(commerce.store_day(o.store_id, o.placed_at), 'YYYY-MM-DD'),
      'paidOn', to_char(p_supply_date, 'YYYY-MM-DD'), 'deliveryPlace', v_place),
    'lines', v_lines, 'shipping', v_ship, 'discounts', v_discounts, 'buckets', v_buckets,
    'totals', jsonb_build_object('netMinor', v_net, 'vatMinor', v_vat, 'grossMinor', v_gross),
    'vatHome', v_vat_home, 'vatMain', v_vat_main,
    'treatment', jsonb_build_object(
      'kind', o.vat_kind, 'reason', commerce.nz(o.vat_treatment ->> 'reason'), 'sellerVatNumber', v_seller_vat, 'buyerVatNumber', v_buyer_vat,
      'iossNumber', CASE WHEN o.vat_kind = 'ioss' THEN commerce.nz(o.vat_treatment ->> 'iossNumber') END, 'statements', v_statements),
    'payments', v_payments, 'deferred', v_deferred, 'notes', v_notes);
END;
$$;
--> statement-breakpoint
-- D935 step 2b: a return's credit note shares the delivery given back and the return shipping among the parts of a split shipping.
-- The shares: an amount divided by the parts' gross, largest remainder, ties to the higher rate (`shareByParts()` in credit-allocation.ts).
CREATE OR REPLACE FUNCTION commerce.shipping_part_shares(p_amount bigint, p_parts jsonb) RETURNS TABLE(n integer, rate numeric, share bigint)
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  WITH p AS (
    SELECT t.n::integer AS n, (t.x ->> 'vatRate')::numeric AS rate, (t.x ->> 'grossMinor')::bigint AS g
      FROM jsonb_array_elements(p_parts) WITH ORDINALITY AS t(x, n)
  ),
  w AS (SELECT sum(g)::numeric AS total FROM p),
  f AS (
    SELECT p.n, p.rate, floor(p_amount::numeric * p.g / w.total)::bigint AS base, (p_amount::numeric * p.g) - floor(p_amount::numeric * p.g / w.total) * w.total AS rest
      FROM p, w WHERE w.total > 0
  ),
  r AS (SELECT f.n, f.rate, f.base, row_number() OVER (ORDER BY f.rest DESC, f.rate DESC) AS k FROM f)
  SELECT r.n, r.rate, r.base + CASE WHEN r.k <= p_amount - (SELECT sum(base) FROM f) THEN 1 ELSE 0 END
    FROM r ORDER BY r.n
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION commerce.make_credit_note(p_store uuid, p_refund uuid, p_return uuid) RETURNS uuid
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
DECLARE
  v_refund commerce.refunds%ROWTYPE;
  v_ret commerce.returns%ROWTYPE;
  v_have_ret boolean := false;
  v_order commerce.orders%ROWTYPE;
  v_order_id uuid;
  v_inv commerce.invoices%ROWTYPE;
  v_source text;
  v_key uuid;
  v_amount bigint;
  v_working jsonb := NULL;
  v_return_number text := NULL;
  v_id uuid;
  v_n integer;
  v_k integer;
  v_rate numeric[];
  v_basis text[];
  v_net_left bigint[];
  v_vat_left bigint[];
  v_gross_left bigint[];
  v_room bigint;
  v_target bigint;
  v_short bigint;
  v_sums bigint[];
  v_clamp bigint[];
  v_final bigint[];
  v_head bigint[];
  v_inw bigint[];
  v_weights bigint[];
  v_shares bigint[];
  v_d bigint;
  v_rows jsonb := '[]'::jsonb;
  v_used boolean := false;
  v_ok boolean;
  v_w jsonb;
  v_part record;
  v_line jsonb;
  v_ship jsonb;
  v_vat bigint[];
  v_buckets jsonb := '[]'::jsonb;
  v_net bigint := 0;
  v_vat_sum bigint := 0;
  v_gross bigint := 0;
  v_before bigint;
  v_number bigint;
  v_prefix text;
  v_docno text;
  v_today date;
  v_notes jsonb;
  v_vh jsonb;
  v_vm jsonb;
  v_vat_home jsonb := NULL;
  v_vat_main jsonb := NULL;
  v_snap jsonb;
  v_event_key text;
  v_is_return boolean;
  v_fx numeric;
  v_pool jsonb;
  v_pool_total bigint;
BEGIN
  -- A change of the business behind the store whose day has come takes effect before anything is numbered (D473).
  PERFORM commerce.apply_business_change(p_store);
  IF p_refund IS NOT NULL THEN
    SELECT * INTO v_refund FROM commerce.refunds WHERE store_id = p_store AND id = p_refund;
    IF NOT FOUND OR v_refund.status <> 'succeeded' THEN RETURN NULL; END IF;
    SELECT p.order_id INTO v_order_id FROM commerce.payments p WHERE p.store_id = p_store AND p.id = v_refund.payment_id;
    SELECT * INTO v_ret FROM commerce.returns WHERE store_id = p_store AND refund_id = p_refund;
    v_have_ret := FOUND;
    v_source := 'refund';
    v_key := p_refund;
    v_amount := v_refund.amount_minor;
    SELECT c.id INTO v_id FROM commerce.credit_notes c WHERE c.store_id = p_store AND c.refund_id = p_refund;
  ELSE
    SELECT * INTO v_ret FROM commerce.returns WHERE store_id = p_store AND id = p_return;
    -- Exchanges (D239): an exchanged return is credited in full by a note of its own (its refunds get none).
    IF NOT FOUND OR coalesce(v_ret.refund_minor, 0) <= 0
       OR NOT (v_ret.outcome = 'exchanged' OR (v_ret.refund_outside AND v_ret.refund_id IS NULL)) THEN RETURN NULL; END IF;
    v_have_ret := true;
    v_order_id := v_ret.order_id;
    v_source := CASE WHEN v_ret.outcome = 'exchanged' THEN 'return_exchange' ELSE 'return_outside' END;
    v_key := p_return;
    v_amount := v_ret.refund_minor;
    SELECT c.id INTO v_id FROM commerce.credit_notes c WHERE c.store_id = p_store AND c.return_id = p_return AND c.source = v_source;
  END IF;
  IF v_id IS NOT NULL THEN RETURN v_id; END IF;
  IF v_have_ret THEN
    v_working := v_ret.refund_working;
    v_return_number := v_ret.number;
  END IF;
  v_is_return := v_have_ret;
  v_event_key := v_key::text;
  IF v_amount IS NULL OR v_amount <= 0 THEN RETURN NULL; END IF;

  SELECT * INTO v_order FROM commerce.orders WHERE store_id = p_store AND id = v_order_id;
  IF NOT FOUND OR v_order.copied_from IS NOT NULL OR v_order.host_id IS NOT NULL THEN RETURN NULL; END IF;
  -- One at a time per order: the order's own invoice is locked (a change's documents lock it too), so two refunds that succeed together cannot both take
  -- what is left.
  SELECT * INTO v_inv FROM commerce.invoices WHERE store_id = p_store AND order_id = v_order_id AND kind = 'order' FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF p_refund IS NOT NULL THEN
    SELECT c.id INTO v_id FROM commerce.credit_notes c WHERE c.store_id = p_store AND c.refund_id = p_refund;
  ELSE
    SELECT c.id INTO v_id FROM commerce.credit_notes c WHERE c.store_id = p_store AND c.return_id = p_return AND c.source = v_source;
  END IF;
  IF v_id IS NOT NULL THEN RETURN v_id; END IF;
  -- The refund of a change's lower total (D174) is credited by the change's own credit note: none of its own, and the order says so once. Every refund naming an
  -- applied change with a lower total is such a refund (one, or several when it was split over the order's payments); a refund naming a change that was never
  -- applied gave back a payment that came too late, which the next test handles.
  IF p_refund IS NOT NULL AND v_refund.order_edit_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM commerce.order_edits e WHERE e.store_id = p_store AND e.id = v_refund.order_edit_id AND e.status = 'applied' AND e.difference_minor < 0
  ) THEN
    IF NOT EXISTS (SELECT 1 FROM commerce.order_events e WHERE e.store_id = p_store AND e.order_id = v_order_id AND e.type = 'credit_note.covered_by_edit' AND e.data ->> 'key' = v_event_key) THEN
      INSERT INTO commerce.order_events (store_id, order_id, type, data, actor)
      VALUES (p_store, v_order_id, 'credit_note.covered_by_edit', jsonb_build_object('key', v_event_key, 'amountMinor', v_amount, 'edit', v_refund.order_edit_id), 'system');
    END IF;
    RETURN NULL;
  END IF;
  -- An exchange's own refund of the original order (the transfer to the exchange order, or the remainder through the provider, D239) is credited by the
  -- return's `return_exchange` note: none of its own, and the order says so once. A refund of the exchange order's payment is an ordinary refund of that order.
  IF p_refund IS NOT NULL AND v_refund.exchange_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM commerce.return_exchanges x WHERE x.store_id = p_store AND x.id = v_refund.exchange_id AND x.order_id = v_order_id
  ) THEN
    IF NOT EXISTS (SELECT 1 FROM commerce.order_events e WHERE e.store_id = p_store AND e.order_id = v_order_id AND e.type = 'credit_note.covered_by_exchange' AND e.data ->> 'key' = v_event_key) THEN
      INSERT INTO commerce.order_events (store_id, order_id, type, data, actor)
      VALUES (p_store, v_order_id, 'credit_note.covered_by_exchange', jsonb_build_object('key', v_event_key, 'amountMinor', v_amount, 'exchange', v_refund.exchange_id), 'system');
    END IF;
    RETURN NULL;
  END IF;
  -- A refund of a payment that is not on the invoice (a no-show fee charged afterwards, D65) reverses no sale: no credit note, and the order says so.
  IF p_refund IS NOT NULL AND NOT commerce.payment_on_invoice(p_store, v_refund.payment_id, v_inv.issued_at) THEN
    IF NOT EXISTS (SELECT 1 FROM commerce.order_events e WHERE e.store_id = p_store AND e.order_id = v_order_id AND e.type = 'credit_note.not_invoiced' AND e.data ->> 'key' = v_event_key) THEN
      INSERT INTO commerce.order_events (store_id, order_id, type, data, actor)
      VALUES (p_store, v_order_id, 'credit_note.not_invoiced', jsonb_build_object('key', v_event_key, 'amountMinor', v_amount, 'paymentId', v_refund.payment_id), 'system');
    END IF;
    RETURN NULL;
  END IF;

  -- What each bucket of the order's invoices (its own and every change's, D174) has left after all their credit notes so far: one pool.
  SELECT array_agg(p.rate ORDER BY p.ord), array_agg(p.basis ORDER BY p.ord), array_agg(p.net_left ORDER BY p.ord),
         array_agg(p.vat_left ORDER BY p.ord), array_agg(p.gross_left ORDER BY p.ord),
         jsonb_agg(jsonb_build_object('rate', p.rate, 'basis', p.basis, 'vatMinor', p.vat_invoiced) ORDER BY p.ord), coalesce(sum(p.gross_invoiced), 0)
    INTO v_rate, v_basis, v_net_left, v_vat_left, v_gross_left, v_pool, v_pool_total
    FROM commerce.order_buckets_left(p_store, v_order_id) p;
  v_n := coalesce(array_length(v_rate, 1), 0);
  v_room := coalesce((SELECT sum(g) FROM unnest(v_gross_left) AS t(g)), 0);
  v_target := least(v_amount, v_room);
  v_short := v_amount - v_target;
  IF v_n = 0 OR v_target <= 0 THEN
    IF NOT EXISTS (SELECT 1 FROM commerce.order_events e WHERE e.store_id = p_store AND e.order_id = v_order_id AND e.type = 'credit_note.short' AND e.data ->> 'key' = v_event_key) THEN
      INSERT INTO commerce.order_events (store_id, order_id, type, data, actor)
      VALUES (p_store, v_order_id, 'credit_note.short', jsonb_build_object('key', v_event_key, 'amountMinor', v_amount, 'creditedMinor', 0, 'shortMinor', v_amount), 'system');
    END IF;
    RETURN NULL;
  END IF;

  -- A return's working is used when it fits the invoice and the amount refunded; else the amount is shared as a plain refund.
  v_ok := v_working IS NOT NULL AND jsonb_typeof(v_working) = 'object' AND jsonb_typeof(v_working -> 'lines') = 'array'
          AND (v_working ->> 'amountMinor')::bigint IS NOT DISTINCT FROM v_amount;
  IF v_ok THEN
    v_sums := array_fill(0::bigint, ARRAY[v_n]);
    v_rows := '[]'::jsonb;
    FOR v_w IN SELECT x FROM jsonb_array_elements(v_working -> 'lines') AS x LOOP
      SELECT l INTO v_line FROM commerce.invoices i, jsonb_array_elements(i.snapshot -> 'lines') AS l
       WHERE i.store_id = p_store AND i.order_id = v_order_id AND l ->> 'lineId' = v_w ->> 'lineId'
       ORDER BY i.issued_at, i.number LIMIT 1;
      IF v_line IS NULL THEN v_ok := false; EXIT; END IF;
      v_k := commerce.bucket_index(v_rate, v_basis, (v_line ->> 'vatRate')::numeric, v_line ->> 'basis');
      IF v_k = 0 THEN v_ok := false; EXIT; END IF;
      IF (v_w ->> 'valueMinor')::bigint > 0 THEN
        v_sums[v_k] := v_sums[v_k] + (v_w ->> 'valueMinor')::bigint;
        v_rows := v_rows || jsonb_build_array(jsonb_build_object(
          'kind', 'goods', 'lineId', v_line ->> 'lineId', 'sku', v_line ->> 'sku', 'title', v_line ->> 'title', 'quantity', (v_w ->> 'quantity')::int,
          'vatRate', (v_line ->> 'vatRate')::numeric, 'basis', v_line ->> 'basis', 'grossMinor', (v_w ->> 'valueMinor')::bigint,
          'netMinor', NULL::bigint, 'vatMinor', NULL::bigint));
      END IF;
      IF (v_w ->> 'deductionMinor')::bigint > 0 THEN
        v_sums[v_k] := v_sums[v_k] - (v_w ->> 'deductionMinor')::bigint;
        v_rows := v_rows || jsonb_build_array(jsonb_build_object(
          'kind', 'deduction', 'lineId', v_line ->> 'lineId', 'sku', v_line ->> 'sku', 'title', v_line ->> 'title', 'quantity', NULL::int,
          'vatRate', (v_line ->> 'vatRate')::numeric, 'basis', v_line ->> 'basis', 'grossMinor', -(v_w ->> 'deductionMinor')::bigint,
          'netMinor', NULL::bigint, 'vatMinor', NULL::bigint));
      END IF;
    END LOOP;
    IF v_ok AND ((v_working ->> 'deliveryMinor')::bigint > 0 OR (v_working ->> 'returnShippingMinor')::bigint > 0) THEN
      v_ship := v_inv.snapshot -> 'shipping';
      IF v_ship IS NULL OR jsonb_typeof(v_ship) <> 'object' THEN
        v_ok := false;
      ELSIF jsonb_typeof(v_ship -> 'parts') = 'array' THEN
        -- A shipping split among the goods' rates (D935): the delivery given back and the return shipping are shared among the parts.
        IF (v_working ->> 'deliveryMinor')::bigint > 0 THEN
          FOR v_part IN SELECT * FROM commerce.shipping_part_shares((v_working ->> 'deliveryMinor')::bigint, v_ship -> 'parts') WHERE share > 0 LOOP
            v_k := commerce.bucket_index(v_rate, v_basis, v_part.rate, 'standard');
            IF v_k = 0 THEN v_ok := false; EXIT; END IF;
            v_sums[v_k] := v_sums[v_k] + v_part.share;
            v_rows := v_rows || jsonb_build_array(jsonb_build_object(
              'kind', 'delivery', 'lineId', NULL::text, 'sku', NULL::text, 'title', v_ship ->> 'label', 'quantity', NULL::int,
              'vatRate', v_part.rate, 'basis', 'standard', 'grossMinor', v_part.share, 'netMinor', NULL::bigint, 'vatMinor', NULL::bigint));
          END LOOP;
        END IF;
        IF v_ok AND (v_working ->> 'returnShippingMinor')::bigint > 0 THEN
          FOR v_part IN SELECT * FROM commerce.shipping_part_shares((v_working ->> 'returnShippingMinor')::bigint, v_ship -> 'parts') WHERE share > 0 LOOP
            v_k := commerce.bucket_index(v_rate, v_basis, v_part.rate, 'standard');
            IF v_k = 0 THEN v_ok := false; EXIT; END IF;
            v_sums[v_k] := v_sums[v_k] - v_part.share;
            v_rows := v_rows || jsonb_build_array(jsonb_build_object(
              'kind', 'return_shipping', 'lineId', NULL::text, 'sku', NULL::text, 'title', NULL::text, 'quantity', NULL::int,
              'vatRate', v_part.rate, 'basis', 'standard', 'grossMinor', -v_part.share, 'netMinor', NULL::bigint, 'vatMinor', NULL::bigint));
          END LOOP;
        END IF;
      ELSE
          v_k := commerce.bucket_index(v_rate, v_basis, (v_ship ->> 'vatRate')::numeric, v_ship ->> 'basis');
          IF v_k = 0 THEN
            v_ok := false;
          ELSE
            IF (v_working ->> 'deliveryMinor')::bigint > 0 THEN
              v_sums[v_k] := v_sums[v_k] + (v_working ->> 'deliveryMinor')::bigint;
              v_rows := v_rows || jsonb_build_array(jsonb_build_object(
                'kind', 'delivery', 'lineId', NULL::text, 'sku', NULL::text, 'title', v_ship ->> 'label', 'quantity', NULL::int,
                'vatRate', (v_ship ->> 'vatRate')::numeric, 'basis', v_ship ->> 'basis', 'grossMinor', (v_working ->> 'deliveryMinor')::bigint,
                'netMinor', NULL::bigint, 'vatMinor', NULL::bigint));
            END IF;
            IF (v_working ->> 'returnShippingMinor')::bigint > 0 THEN
              v_sums[v_k] := v_sums[v_k] - (v_working ->> 'returnShippingMinor')::bigint;
              v_rows := v_rows || jsonb_build_array(jsonb_build_object(
                'kind', 'return_shipping', 'lineId', NULL::text, 'sku', NULL::text, 'title', NULL::text, 'quantity', NULL::int,
                'vatRate', (v_ship ->> 'vatRate')::numeric, 'basis', v_ship ->> 'basis', 'grossMinor', -(v_working ->> 'returnShippingMinor')::bigint,
                'netMinor', NULL::bigint, 'vatMinor', NULL::bigint));
            END IF;
        END IF;
      END IF;
    END IF;
  END IF;

  IF v_ok THEN
    v_used := true;
    v_clamp := ARRAY(SELECT greatest(0, least(v_sums[i], v_gross_left[i])) FROM generate_subscripts(v_sums, 1) AS i ORDER BY i);
    v_d := v_target - (SELECT sum(c) FROM unnest(v_clamp) AS t(c));
    v_final := v_clamp;
    IF v_d > 0 THEN
      v_head := ARRAY(SELECT v_gross_left[i] - v_clamp[i] FROM generate_subscripts(v_clamp, 1) AS i ORDER BY i);
      v_inw := ARRAY(SELECT CASE WHEN v_clamp[i] > 0 THEN v_head[i] ELSE 0 END FROM generate_subscripts(v_clamp, 1) AS i ORDER BY i);
      v_weights := CASE WHEN (SELECT sum(w) FROM unnest(v_inw) AS t(w)) >= v_d THEN v_inw ELSE v_head END;
      v_shares := commerce.distribute_minor(v_d, v_weights, v_rate);
      v_final := ARRAY(SELECT v_final[i] + v_shares[i] FROM generate_subscripts(v_final, 1) AS i ORDER BY i);
    ELSIF v_d < 0 THEN
      v_shares := commerce.distribute_minor(-v_d, v_clamp, v_rate);
      v_final := ARRAY(SELECT v_final[i] - v_shares[i] FROM generate_subscripts(v_final, 1) AS i ORDER BY i);
    END IF;
  ELSE
    v_used := false;
    v_final := commerce.distribute_minor(v_target, v_gross_left, v_rate);
  END IF;

  -- Net, VAT and gross per bucket.
  v_vat := ARRAY(SELECT commerce.credit_vat(v_final[i], v_rate[i], v_gross_left[i], v_net_left[i], v_vat_left[i]) FROM generate_subscripts(v_final, 1) AS i ORDER BY i);
  IF NOT v_used THEN
    v_rows := '[]'::jsonb;
    FOR v_k IN 1..v_n LOOP
      IF v_final[v_k] > 0 THEN
        v_rows := v_rows || jsonb_build_array(jsonb_build_object(
          'kind', 'refund', 'lineId', NULL::text, 'sku', NULL::text, 'title', NULL::text, 'quantity', NULL::int,
          'vatRate', v_rate[v_k], 'basis', v_basis[v_k], 'grossMinor', v_final[v_k],
          'netMinor', v_final[v_k] - v_vat[v_k], 'vatMinor', v_vat[v_k]));
      END IF;
    END LOOP;
  ELSE
    -- What the working did not fit into the buckets (a staff adjustment, a return shipping larger than the delivery given back) is shown as adjustment rows.
    FOR v_k IN 1..v_n LOOP
      IF v_final[v_k] - v_sums[v_k] <> 0 THEN
        v_rows := v_rows || jsonb_build_array(jsonb_build_object(
          'kind', 'adjustment', 'lineId', NULL::text, 'sku', NULL::text, 'title', NULL::text, 'quantity', NULL::int,
          'vatRate', v_rate[v_k], 'basis', v_basis[v_k], 'grossMinor', v_final[v_k] - v_sums[v_k],
          'netMinor', NULL::bigint, 'vatMinor', NULL::bigint));
      END IF;
    END LOOP;
  END IF;
  FOR v_k IN 1..v_n LOOP
    IF v_final[v_k] > 0 THEN
      v_buckets := v_buckets || jsonb_build_array(jsonb_build_object(
        'rate', v_rate[v_k], 'basis', v_basis[v_k], 'netMinor', v_final[v_k] - v_vat[v_k], 'vatMinor', v_vat[v_k], 'grossMinor', v_final[v_k]));
      v_net := v_net + v_final[v_k] - v_vat[v_k];
      v_vat_sum := v_vat_sum + v_vat[v_k];
      v_gross := v_gross + v_final[v_k];
    END IF;
  END LOOP;
  IF v_gross <= 0 THEN RETURN NULL; END IF;

  SELECT coalesce(sum(c.total_minor), 0) INTO v_before FROM commerce.credit_notes c JOIN commerce.invoices i ON i.store_id = c.store_id AND i.id = c.invoice_id
   WHERE c.store_id = p_store AND i.order_id = v_order_id;
  SELECT coalesce(jsonb_agg(n ORDER BY ord), '[]'::jsonb) INTO v_notes FROM (VALUES
    (1, 'credit_capped', v_short > 0),
    (2, 'working_not_used', v_working IS NOT NULL AND NOT v_used)
  ) AS t(ord, n, cond) WHERE cond;

  -- The VAT in the seller's currency and in the main currency, at the invoice's rate (a credit note reduces the VAT of the same supply), as
  -- the difference of the cumulative conversions per bucket, so the credit notes of an invoice add up to the invoice's own converted VAT.
  v_vh := v_inv.snapshot -> 'vatHome';
  IF v_vh IS NOT NULL AND jsonb_typeof(v_vh) = 'object' THEN
    v_fx := (v_vh ->> 'fxRate')::numeric;
    v_vat_home := v_vh || jsonb_build_object('vatMinor', commerce.credit_vat_converted(v_pool, v_vat_left, v_vat, v_fx));
  END IF;
  v_vm := v_inv.snapshot -> 'vatMain';
  IF v_vm IS NOT NULL AND jsonb_typeof(v_vm) = 'object' THEN
    IF jsonb_typeof(v_vm -> 'fxRate') = 'number' THEN
      v_fx := (v_vm ->> 'fxRate')::numeric;
      v_vat_main := v_vm || jsonb_build_object('vatMinor', commerce.credit_vat_converted(v_pool, v_vat_left, v_vat, v_fx));
    ELSE
      v_vat_main := v_vm || jsonb_build_object('vatMinor', v_vat_sum);
    END IF;
  END IF;

  v_today := commerce.store_day(p_store, now());
  -- The number last: the series' row lock is held from here to the end of the transaction.
  v_number := commerce.next_document_number(p_store, 'credit_note');
  SELECT s.prefix INTO v_prefix FROM commerce.document_series s WHERE s.store_id = p_store AND s.series = 'credit_note';
  v_docno := v_prefix || v_number::text;

  v_snap := jsonb_build_object(
    'version', 1, 'documentType', 'credit_note', 'number', v_docno, 'issuedOn', to_char(v_today, 'YYYY-MM-DD'),
    'locale', v_inv.snapshot -> 'locale', 'language', v_inv.snapshot -> 'language', 'currency', v_inv.snapshot -> 'currency',
    'seller', v_inv.snapshot -> 'seller', 'buyer', v_inv.snapshot -> 'buyer', 'order', v_inv.snapshot -> 'order',
    'refersTo', jsonb_build_object('invoiceId', v_inv.id, 'invoiceNumber', v_inv.snapshot ->> 'number', 'invoiceIssuedOn', v_inv.snapshot ->> 'issuedOn'),
    'reason', jsonb_build_object('kind', CASE WHEN v_is_return THEN 'return' ELSE 'refund' END, 'returnNumber', v_return_number),
    'source', v_source, 'lines', v_rows, 'buckets', v_buckets,
    'totals', jsonb_build_object('netMinor', v_net, 'vatMinor', v_vat_sum, 'grossMinor', v_gross),
    'vatHome', v_vat_home, 'vatMain', v_vat_main, 'treatment', v_inv.snapshot -> 'treatment',
    'position', jsonb_build_object(
      'invoiceTotalMinor', v_pool_total, 'creditedBeforeMinor', v_before,
      'creditedNowMinor', v_gross, 'leftOnInvoiceMinor', v_pool_total - v_before - v_gross),
    'notes', v_notes);

  PERFORM set_config('commerce.issuing_document', v_key::text, true);
  INSERT INTO commerce.credit_notes (
    store_id, invoice_id, refund_id, return_id, series, number, document_number, currency, total_minor, tax_minor, net_minor,
    source, issued_on, locale, vat_home_currency, vat_home_minor, fx_rate, fx_as_of, fx_source, snapshot, public_token
  ) VALUES (
    p_store, v_inv.id, p_refund, CASE WHEN p_refund IS NULL THEN p_return END, 'credit_note', v_number, v_docno, v_inv.currency, v_gross, v_vat_sum, v_net,
    v_source, v_today, v_inv.locale,
    v_vat_home ->> 'currency', (v_vat_home ->> 'vatMinor')::bigint, v_inv.fx_rate, v_inv.fx_as_of, v_inv.fx_source,
    v_snap, commerce.new_document_token('crn_')
  ) RETURNING id INTO v_id;
  PERFORM set_config('commerce.issuing_document', '', true);

  INSERT INTO commerce.order_events (store_id, order_id, type, data, actor)
  VALUES (p_store, v_order_id, 'credit_note.issued',
          jsonb_build_object('creditNoteId', v_id, 'number', v_docno, 'key', v_event_key, 'amountMinor', v_gross), 'system');
  IF v_short > 0 THEN
    INSERT INTO commerce.order_events (store_id, order_id, type, data, actor)
    VALUES (p_store, v_order_id, 'credit_note.short', jsonb_build_object('key', v_event_key, 'amountMinor', v_amount, 'creditedMinor', v_gross, 'shortMinor', v_short), 'system');
  END IF;
  RETURN v_id;
END;
$$;
