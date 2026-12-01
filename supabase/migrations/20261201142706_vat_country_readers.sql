-- D926 step 1: the VAT country's foreign keys on carts and orders, added not valid in the file before, are validated; and the two
-- functions that fall back to a country's standard rate for shipping read the order's VAT country, else its market's (unchanged while
-- vat_country is null, as it is everywhere until a store has an international market). Bodies as in the baseline, one line changed each.
ALTER TABLE "commerce"."carts" VALIDATE CONSTRAINT "carts_vat_country_countries_code_fk";--> statement-breakpoint
ALTER TABLE "commerce"."orders" VALIDATE CONSTRAINT "orders_vat_country_countries_code_fk";--> statement-breakpoint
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
  IF o.shipping_minor = 0 AND v_ship_gross = 0 THEN
    v_ship := NULL;
  ELSE
    v_ship := jsonb_build_object(
      'label', commerce.nz(o.delivery ->> 'label'), 'netBeforeMinor', v_ship_list, 'discountNetMinor', v_ship_list - v_ship_net,
      'netMinor', v_ship_net, 'vatRate', CASE WHEN rc THEN 0 ELSE v_ship_rate END,
      'basis', CASE WHEN rc THEN 'reverse_charge' ELSE 'standard' END, 'vatMinor', v_ship_vat, 'grossMinor', v_ship_gross,
      'wouldHaveRate', CASE WHEN rc THEN v_ship_rate END);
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
         WHERE v_ship IS NOT NULL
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
CREATE OR REPLACE FUNCTION commerce.make_edit_documents(p_store uuid, p_edit uuid) RETURNS text
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
DECLARE
  e commerce.order_edits%ROWTYPE;
  o commerce.orders%ROWTYPE;
  st commerce.stores%ROWTYPE;
  v_inv commerce.invoices%ROWTYPE;
  v_tz text;
  v_today date;
  v_supply date;
  v_ship_rate numeric;
  v_ship_gross bigint;
  v_ship_vat bigint;
  v_label text;
  -- The credit side.
  v_rate numeric[];
  v_basis text[];
  v_net_left bigint[];
  v_vat_left bigint[];
  v_gross_left bigint[];
  v_pool jsonb;
  v_pool_total bigint;
  v_before bigint;
  v_n integer;
  v_k integer;
  v_want_g bigint[];
  v_want_v bigint[];
  v_final bigint[];
  v_vat bigint[];
  v_rows jsonb := '[]'::jsonb;
  v_r record;
  v_line jsonb;
  v_lrate numeric;
  v_lbasis text;
  v_buckets jsonb := '[]'::jsonb;
  v_net bigint := 0;
  v_vsum bigint := 0;
  v_gross bigint := 0;
  v_short bigint := 0;
  v_vh jsonb;
  v_vm jsonb;
  v_vat_home jsonb;
  v_vat_main jsonb;
  v_fx numeric;
  v_number bigint;
  v_prefix text;
  v_docno text;
  v_snap jsonb;
  v_id uuid;
  v_notes jsonb;
  -- The invoice side.
  v_lines jsonb;
  v_rounded boolean;
  v_ship jsonb;
  v_ibuckets jsonb;
  v_inet bigint;
  v_ivat bigint;
  v_igross bigint;
  v_exempt boolean;
  v_statements jsonb;
  v_home text;
  v_main text;
  v_paid_now bigint := 0;
  v_provider text;
  v_method text;
  v_received date;
  v_payments jsonb;
  v_inv_notes jsonb;
BEGIN
  -- A change of the business behind the store whose day has come takes effect before anything is numbered (D473).
  PERFORM commerce.apply_business_change(p_store);
  SELECT * INTO e FROM commerce.order_edits WHERE store_id = p_store AND id = p_edit FOR UPDATE;
  IF NOT FOUND OR e.status <> 'applied' THEN RETURN NULL; END IF;
  IF e.documents IN ('issued', 'not_invoiced', 'in_original') THEN RETURN e.documents; END IF;
  SELECT * INTO o FROM commerce.orders WHERE store_id = p_store AND id = e.order_id;
  IF o.copied_from IS NOT NULL OR o.host_id IS NOT NULL THEN
    UPDATE commerce.order_edits SET documents = 'not_invoiced' WHERE id = p_edit;
    RETURN 'not_invoiced';
  END IF;
  -- One at a time per order: the same lock as a refund's credit note.
  SELECT * INTO v_inv FROM commerce.invoices WHERE store_id = p_store AND order_id = e.order_id AND kind = 'order' FOR UPDATE;
  IF NOT FOUND THEN
    IF commerce.invoice_eligibility(o.id) <> 'ok' THEN
      UPDATE commerce.order_edits SET documents = 'not_invoiced' WHERE id = p_edit;
      RETURN 'not_invoiced';
    END IF;
    IF e.documents <> 'waiting' THEN UPDATE commerce.order_edits SET documents = 'waiting' WHERE id = p_edit; END IF;
    RETURN 'waiting';
  END IF;
  IF v_inv.issued_at > e.applied_at THEN
    UPDATE commerce.order_edits SET documents = 'in_original' WHERE id = p_edit;
    RETURN 'in_original';
  END IF;

  SELECT * INTO st FROM commerce.stores WHERE id = p_store;
  v_tz := coalesce(st.time_zone, 'UTC');
  v_today := commerce.store_day(p_store, now());
  v_label := commerce.nz(o.delivery ->> 'label');
  -- The shipping's VAT moved by what the change's VAT moved beyond its lines (the order keeps one shipping rate, frozen when it was placed).
  v_ship_rate := coalesce(o.shipping_tax_rate, (v_inv.snapshot -> 'shipping' ->> 'vatRate')::numeric, commerce.vat_rate(coalesce(o.vat_country, o.market_code), 'standard', o.placed_at), 0);
  v_ship_gross := e.shipping_after - e.shipping_before;
  v_ship_vat := e.tax_delta
    - coalesce((SELECT sum(ol.tax_minor) FROM commerce.order_lines ol WHERE ol.store_id = p_store AND ol.order_id = e.order_id AND ol.order_edit_id = p_edit), 0)
    + coalesce((SELECT sum(l.tax_minor) FROM commerce.order_edit_lines l WHERE l.store_id = p_store AND l.order_edit_id = p_edit AND l.kind IN ('remove', 'reduce')), 0);
  v_ship_vat := CASE WHEN v_ship_gross > 0 THEN greatest(0, least(v_ship_vat, v_ship_gross))
                     WHEN v_ship_gross < 0 THEN greatest(0, least(-v_ship_vat, -v_ship_gross))
                     ELSE 0 END;

  -- ---- The credit note: what the change took off ----
  SELECT array_agg(p.rate ORDER BY p.ord), array_agg(p.basis ORDER BY p.ord), array_agg(p.net_left ORDER BY p.ord),
         array_agg(p.vat_left ORDER BY p.ord), array_agg(p.gross_left ORDER BY p.ord),
         jsonb_agg(jsonb_build_object('rate', p.rate, 'basis', p.basis, 'vatMinor', p.vat_invoiced) ORDER BY p.ord), coalesce(sum(p.gross_invoiced), 0)
    INTO v_rate, v_basis, v_net_left, v_vat_left, v_gross_left, v_pool, v_pool_total
    FROM commerce.order_buckets_left(p_store, e.order_id) p;
  v_n := coalesce(array_length(v_rate, 1), 0);
  v_want_g := array_fill(0::bigint, ARRAY[greatest(v_n, 1)]);
  v_want_v := array_fill(0::bigint, ARRAY[greatest(v_n, 1)]);
  FOR v_r IN
    SELECT l.n, l.order_line_id, l.sku, l.title, l.quantity, l.total_minor, l.tax_minor, l.tax_rate
      FROM commerce.order_edit_lines l WHERE l.store_id = p_store AND l.order_edit_id = p_edit AND l.kind IN ('remove', 'reduce') AND l.total_minor > 0
     ORDER BY l.n
  LOOP
    -- The rate and basis the line had on its invoice (the order's own, or an earlier change's).
    SELECT x INTO v_line FROM commerce.invoices i, jsonb_array_elements(i.snapshot -> 'lines') AS x
     WHERE i.store_id = p_store AND i.order_id = e.order_id AND x ->> 'lineId' = v_r.order_line_id::text
     ORDER BY i.issued_at, i.number LIMIT 1;
    v_lrate := coalesce((v_line ->> 'vatRate')::numeric, v_r.tax_rate);
    v_lbasis := coalesce(v_line ->> 'basis', 'standard');
    v_k := commerce.bucket_index(v_rate, v_basis, v_lrate, v_lbasis);
    v_rows := v_rows || jsonb_build_array(jsonb_build_object(
      'kind', 'goods', 'lineId', v_r.order_line_id, 'sku', v_r.sku, 'title', v_r.title, 'quantity', v_r.quantity,
      'vatRate', v_lrate, 'basis', v_lbasis, 'grossMinor', v_r.total_minor, 'netMinor', NULL::bigint, 'vatMinor', NULL::bigint));
    IF v_k > 0 THEN
      v_want_g[v_k] := v_want_g[v_k] + v_r.total_minor;
      v_want_v[v_k] := v_want_v[v_k] + v_r.tax_minor;
    ELSE
      v_short := v_short + v_r.total_minor;
    END IF;
  END LOOP;
  IF v_ship_gross < 0 THEN
    v_lrate := coalesce((v_inv.snapshot -> 'shipping' ->> 'vatRate')::numeric, v_ship_rate);
    v_lbasis := coalesce(v_inv.snapshot -> 'shipping' ->> 'basis', 'standard');
    v_k := commerce.bucket_index(v_rate, v_basis, v_lrate, v_lbasis);
    v_rows := v_rows || jsonb_build_array(jsonb_build_object(
      'kind', 'delivery', 'lineId', NULL::text, 'sku', NULL::text, 'title', v_label, 'quantity', NULL::int,
      'vatRate', v_lrate, 'basis', v_lbasis, 'grossMinor', -v_ship_gross, 'netMinor', NULL::bigint, 'vatMinor', NULL::bigint));
    IF v_k > 0 THEN
      v_want_g[v_k] := v_want_g[v_k] - v_ship_gross;
      v_want_v[v_k] := v_want_v[v_k] + v_ship_vat;
    ELSE
      v_short := v_short - v_ship_gross;
    END IF;
  END IF;
  IF v_n > 0 THEN
    v_final := ARRAY(SELECT greatest(0, least(v_want_g[i], v_gross_left[i])) FROM generate_series(1, v_n) AS i ORDER BY i);
    v_short := v_short + (SELECT coalesce(sum(v_want_g[i] - v_final[i]), 0) FROM generate_series(1, v_n) AS i);
    -- The VAT the units carried when the whole of it fits; otherwise the VAT in what fits (credit_vat()), never more than is left or so little the net exceeds it.
    v_vat := ARRAY(SELECT CASE WHEN v_final[i] = 0 THEN 0::bigint
                               WHEN v_final[i] = v_want_g[i] THEN greatest(least(v_want_v[i], v_vat_left[i], v_final[i]), v_final[i] - v_net_left[i])
                               ELSE commerce.credit_vat(v_final[i], v_rate[i], v_gross_left[i], v_net_left[i], v_vat_left[i]) END
                     FROM generate_series(1, v_n) AS i ORDER BY i);
    FOR v_k IN 1..v_n LOOP
      IF v_final[v_k] - v_want_g[v_k] <> 0 THEN
        v_rows := v_rows || jsonb_build_array(jsonb_build_object(
          'kind', 'adjustment', 'lineId', NULL::text, 'sku', NULL::text, 'title', NULL::text, 'quantity', NULL::int,
          'vatRate', v_rate[v_k], 'basis', v_basis[v_k], 'grossMinor', v_final[v_k] - v_want_g[v_k], 'netMinor', NULL::bigint, 'vatMinor', NULL::bigint));
      END IF;
      IF v_final[v_k] > 0 THEN
        v_buckets := v_buckets || jsonb_build_array(jsonb_build_object(
          'rate', v_rate[v_k], 'basis', v_basis[v_k], 'netMinor', v_final[v_k] - v_vat[v_k], 'vatMinor', v_vat[v_k], 'grossMinor', v_final[v_k]));
        v_net := v_net + v_final[v_k] - v_vat[v_k];
        v_vsum := v_vsum + v_vat[v_k];
        v_gross := v_gross + v_final[v_k];
      END IF;
    END LOOP;
  END IF;

  IF v_gross > 0 THEN
    SELECT coalesce(sum(c.total_minor), 0) INTO v_before FROM commerce.credit_notes c JOIN commerce.invoices i ON i.store_id = c.store_id AND i.id = c.invoice_id
     WHERE c.store_id = p_store AND i.order_id = e.order_id;
    v_vh := v_inv.snapshot -> 'vatHome';
    v_vat_home := NULL;
    IF v_vh IS NOT NULL AND jsonb_typeof(v_vh) = 'object' THEN
      v_vat_home := v_vh || jsonb_build_object('vatMinor', commerce.credit_vat_converted(v_pool, v_vat_left, v_vat, (v_vh ->> 'fxRate')::numeric));
    END IF;
    v_vm := v_inv.snapshot -> 'vatMain';
    v_vat_main := NULL;
    IF v_vm IS NOT NULL AND jsonb_typeof(v_vm) = 'object' THEN
      IF jsonb_typeof(v_vm -> 'fxRate') = 'number' THEN
        v_vat_main := v_vm || jsonb_build_object('vatMinor', commerce.credit_vat_converted(v_pool, v_vat_left, v_vat, (v_vm ->> 'fxRate')::numeric));
      ELSE
        v_vat_main := v_vm || jsonb_build_object('vatMinor', v_vsum);
      END IF;
    END IF;
    SELECT coalesce(jsonb_agg(x ORDER BY ord), '[]'::jsonb) INTO v_notes FROM (VALUES (1, 'credit_capped', v_short > 0)) AS t(ord, x, cond) WHERE cond;
    v_number := commerce.next_document_number(p_store, 'credit_note');
    SELECT s.prefix INTO v_prefix FROM commerce.document_series s WHERE s.store_id = p_store AND s.series = 'credit_note';
    v_docno := v_prefix || v_number::text;
    v_snap := jsonb_build_object(
      'version', 1, 'documentType', 'credit_note', 'number', v_docno, 'issuedOn', to_char(v_today, 'YYYY-MM-DD'),
      'locale', v_inv.snapshot -> 'locale', 'language', v_inv.snapshot -> 'language', 'currency', v_inv.snapshot -> 'currency',
      'seller', v_inv.snapshot -> 'seller', 'buyer', v_inv.snapshot -> 'buyer', 'order', v_inv.snapshot -> 'order',
      'refersTo', jsonb_build_object('invoiceId', v_inv.id, 'invoiceNumber', v_inv.snapshot ->> 'number', 'invoiceIssuedOn', v_inv.snapshot ->> 'issuedOn'),
      'reason', jsonb_build_object('kind', 'order_edit', 'returnNumber', NULL::text, 'editSeq', e.seq),
      'source', 'order_edit', 'lines', v_rows, 'buckets', v_buckets,
      'totals', jsonb_build_object('netMinor', v_net, 'vatMinor', v_vsum, 'grossMinor', v_gross),
      'vatHome', v_vat_home, 'vatMain', v_vat_main, 'treatment', v_inv.snapshot -> 'treatment',
      'position', jsonb_build_object('invoiceTotalMinor', v_pool_total, 'creditedBeforeMinor', v_before, 'creditedNowMinor', v_gross,
                                     'leftOnInvoiceMinor', v_pool_total - v_before - v_gross),
      'notes', v_notes);
    PERFORM set_config('commerce.issuing_document', p_edit::text, true);
    INSERT INTO commerce.credit_notes (
      store_id, invoice_id, refund_id, return_id, order_edit_id, series, number, document_number, currency, total_minor, tax_minor, net_minor,
      source, issued_on, locale, vat_home_currency, vat_home_minor, fx_rate, fx_as_of, fx_source, snapshot, public_token
    ) VALUES (
      p_store, v_inv.id, NULL, NULL, p_edit, 'credit_note', v_number, v_docno, v_inv.currency, v_gross, v_vsum, v_net,
      'order_edit', v_today, v_inv.locale,
      v_vat_home ->> 'currency', (v_vat_home ->> 'vatMinor')::bigint, v_inv.fx_rate, v_inv.fx_as_of, v_inv.fx_source,
      v_snap, commerce.new_document_token('crn_')
    ) RETURNING id INTO v_id;
    PERFORM set_config('commerce.issuing_document', '', true);
    INSERT INTO commerce.order_events (store_id, order_id, type, data, actor)
    VALUES (p_store, e.order_id, 'credit_note.issued', jsonb_build_object('creditNoteId', v_id, 'number', v_docno, 'key', p_edit, 'amountMinor', v_gross, 'edit', e.seq), 'system');
  END IF;

  -- ---- The additional invoice: what the change added ----
  WITH base AS (
    SELECT ol.ctid AS ord, ol.id, ol.sku, ol.title, ol.quantity, ol.unit_price_minor, ol.total_minor, ol.tax_minor, ol.tax_rate, ol.delivery, ol.gift, p.vat_category
      FROM commerce.order_lines ol
      LEFT JOIN commerce.product_variants v ON v.store_id = ol.store_id AND v.id = ol.variant_id
      LEFT JOIN commerce.products p ON p.store_id = v.store_id AND p.id = v.product_id
     WHERE ol.store_id = p_store AND ol.order_id = e.order_id AND ol.order_edit_id = p_edit
  ), c2 AS (
    SELECT base.*, total_minor - tax_minor AS net,
           greatest(unit_price_minor * quantity - commerce.vat_incl(unit_price_minor * quantity, tax_rate), total_minor - tax_minor) AS list_net
      FROM base
  ), c3 AS (
    SELECT c2.*, (2 * list_net + quantity) / (2 * quantity::bigint) AS unit_net FROM c2
  )
  SELECT
    coalesce(jsonb_agg(jsonb_build_object(
      'lineId', id, 'sku', sku, 'title', title,
      'kind', CASE WHEN gift THEN 'gift' WHEN delivery = 'digital' THEN 'download' WHEN delivery = 'service' THEN 'service' ELSE 'goods' END,
      'quantity', quantity, 'listNetMinor', list_net, 'discountNetMinor', list_net - net, 'netMinor', net,
      'vatRate', tax_rate, 'basis', CASE WHEN vat_category = 'exempt' THEN 'exempt' ELSE 'standard' END,
      'vatMinor', tax_minor, 'grossMinor', total_minor, 'unitNetMinor', unit_net,
      'serviceDate', NULL::text, 'service', NULL::jsonb, 'wouldHaveRate', NULL::numeric
    ) ORDER BY ord), '[]'::jsonb),
    coalesce(bool_or(unit_net * quantity <> list_net), false)
    INTO v_lines, v_rounded
    FROM c3;
  v_ship := NULL;
  IF v_ship_gross > 0 THEN
    v_ship := jsonb_build_object(
      'label', v_label, 'netBeforeMinor', v_ship_gross - v_ship_vat, 'discountNetMinor', 0, 'netMinor', v_ship_gross - v_ship_vat,
      'vatRate', v_ship_rate, 'basis', 'standard', 'vatMinor', v_ship_vat, 'grossMinor', v_ship_gross, 'wouldHaveRate', NULL::numeric);
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('rate', rate, 'basis', basis, 'netMinor', n, 'vatMinor', v, 'grossMinor', g) ORDER BY rate DESC, basis), '[]'::jsonb)
    INTO v_ibuckets
    FROM (
      SELECT rate, basis, sum(n)::bigint AS n, sum(v)::bigint AS v, sum(g)::bigint AS g FROM (
        SELECT (l ->> 'vatRate')::numeric AS rate, l ->> 'basis' AS basis, (l ->> 'netMinor')::bigint AS n, (l ->> 'vatMinor')::bigint AS v, (l ->> 'grossMinor')::bigint AS g
          FROM jsonb_array_elements(v_lines) AS l
        UNION ALL
        SELECT (v_ship ->> 'vatRate')::numeric, v_ship ->> 'basis', (v_ship ->> 'netMinor')::bigint, (v_ship ->> 'vatMinor')::bigint, (v_ship ->> 'grossMinor')::bigint
         WHERE v_ship IS NOT NULL
      ) x GROUP BY rate, basis HAVING sum(n) <> 0 OR sum(v) <> 0 OR sum(g) <> 0
    ) y;
  SELECT coalesce(sum((b ->> 'netMinor')::bigint), 0), coalesce(sum((b ->> 'vatMinor')::bigint), 0), coalesce(sum((b ->> 'grossMinor')::bigint), 0),
         coalesce(bool_or(b ->> 'basis' = 'exempt'), false)
    INTO v_inet, v_ivat, v_igross, v_exempt FROM jsonb_array_elements(v_ibuckets) AS b;

  IF v_igross > 0 THEN
    -- The treatment is the original's; its statements are the original's but for `exempt`, which is this invoice's own.
    SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY ord), '[]'::jsonb) INTO v_statements
      FROM (VALUES
        (1, 'reverse_charge', (v_inv.snapshot -> 'treatment' -> 'statements') ? 'reverse_charge'),
        (2, 'ioss', (v_inv.snapshot -> 'treatment' -> 'statements') ? 'ioss'),
        (3, 'not_registered', (v_inv.snapshot -> 'treatment' -> 'statements') ? 'not_registered'),
        (4, 'exempt', v_exempt)
      ) AS t(ord, s, cond) WHERE cond;
    -- The VAT in the seller's currency (Art. 230) at the rates of the day it is issued (a supply of its own), and in the store's main currency.
    v_vat_home := NULL;
    SELECT c.currency::text INTO v_home FROM commerce.countries c WHERE c.code = st.country;
    IF v_ivat > 0 AND commerce.home_vat_required(st.country::text, o.currency::text, v_home) THEN
      v_fx := commerce.fx_factor(o.store_id, o.currency::text, v_home);
      IF v_fx IS NULL THEN
        RAISE EXCEPTION 'invoice.no_exchange_rate: the VAT of the change cannot be stated in % without a rate', v_home USING ERRCODE = 'check_violation';
      END IF;
      v_vat_home := jsonb_build_object(
        'currency', v_home,
        'vatMinor', (SELECT coalesce(sum(commerce.convert_with((b ->> 'vatMinor')::bigint, v_fx)), 0) FROM jsonb_array_elements(v_ibuckets) AS b),
        'fxRate', v_fx, 'asOf', to_char(commerce.fx_as_of(o.store_id, o.currency::text, v_home), 'YYYY-MM-DD'),
        'source', CASE WHEN st.rates_auto THEN 'ecb_auto' ELSE 'owner' END);
    END IF;
    v_main := commerce.main_currency(o.store_id);
    v_vat_main := NULL;
    IF o.currency::text = v_main THEN
      v_vat_main := jsonb_build_object('currency', v_main, 'vatMinor', v_ivat, 'fxRate', NULL::numeric);
    ELSE
      v_fx := commerce.fx_factor(o.store_id, o.currency::text, v_main);
      IF v_fx IS NOT NULL THEN
        v_vat_main := jsonb_build_object(
          'currency', v_main,
          'vatMinor', (SELECT coalesce(sum(commerce.convert_with((b ->> 'vatMinor')::bigint, v_fx)), 0) FROM jsonb_array_elements(v_ibuckets) AS b),
          'fxRate', v_fx);
      END IF;
    END IF;
    -- How it was paid: the change's own payment, and the rest settled against what was paid for the original invoice.
    IF e.payment_id IS NOT NULL THEN
      SELECT p.provider, p.method, p.received_on INTO v_provider, v_method, v_received FROM commerce.payments p WHERE p.store_id = p_store AND p.id = e.payment_id;
      v_paid_now := least(greatest(e.difference_minor, 0), v_igross);
    END IF;
    SELECT coalesce(jsonb_agg(x ORDER BY ord), '[]'::jsonb) INTO v_payments FROM (
      SELECT 1 AS ord, CASE WHEN v_provider = 'manual'
               THEN jsonb_build_object('kind', 'paid_outside', 'amountMinor', v_paid_now, 'provider', 'manual', 'method', v_method)
               ELSE jsonb_build_object('kind', 'paid_online', 'amountMinor', v_paid_now, 'provider', coalesce(v_provider, 'stripe')) END AS x
       WHERE v_paid_now > 0
      UNION ALL
      SELECT 2, jsonb_build_object('kind', 'settled_by_order', 'amountMinor', v_igross - v_paid_now, 'provider', 'order', 'invoiceNumber', v_inv.snapshot ->> 'number')
       WHERE v_igross - v_paid_now > 0
    ) pp;
    v_supply := CASE WHEN v_provider = 'manual' AND v_received IS NOT NULL THEN least(v_received, v_today) ELSE commerce.store_day(p_store, e.applied_at) END;
    SELECT coalesce(jsonb_agg(n ORDER BY ord), '[]'::jsonb) INTO v_inv_notes FROM (VALUES
      (1, 'buyer_incomplete', NOT coalesce((v_inv.snapshot -> 'buyer' ->> 'complete')::boolean, true)),
      (2, 'unit_price_rounded', v_rounded)
    ) AS t(ord, n, cond) WHERE cond;

    v_number := commerce.next_document_number(p_store, 'invoice');
    SELECT s.prefix INTO v_prefix FROM commerce.document_series s WHERE s.store_id = p_store AND s.series = 'invoice';
    v_docno := v_prefix || v_number::text;
    v_snap := jsonb_build_object(
      'version', 1, 'documentType', 'invoice', 'invoiceKind', 'order_edit', 'number', v_docno,
      'issuedOn', to_char(v_today, 'YYYY-MM-DD'), 'supplyDate', to_char(v_supply, 'YYYY-MM-DD'),
      'locale', v_inv.snapshot -> 'locale', 'language', v_inv.snapshot -> 'language', 'currency', v_inv.snapshot -> 'currency',
      'seller', v_inv.snapshot -> 'seller', 'buyer', v_inv.snapshot -> 'buyer', 'order', v_inv.snapshot -> 'order',
      'refersTo', jsonb_build_object('invoiceId', v_inv.id, 'invoiceNumber', v_inv.snapshot ->> 'number', 'invoiceIssuedOn', v_inv.snapshot ->> 'issuedOn'),
      'edit', jsonb_build_object('seq', e.seq),
      'lines', v_lines, 'shipping', v_ship, 'discounts', '[]'::jsonb, 'buckets', v_ibuckets,
      'totals', jsonb_build_object('netMinor', v_inet, 'vatMinor', v_ivat, 'grossMinor', v_igross),
      'vatHome', v_vat_home, 'vatMain', v_vat_main,
      'treatment', (v_inv.snapshot -> 'treatment') || jsonb_build_object('statements', v_statements),
      'payments', v_payments, 'deferred', '[]'::jsonb, 'notes', v_inv_notes);
    PERFORM set_config('commerce.issuing_document', p_edit::text, true);
    INSERT INTO commerce.invoices (
      store_id, order_id, order_edit_id, series, number, document_number, currency, total_minor, tax_minor, net_minor, kind, issued_on, supply_date,
      locale, vat_kind, vat_home_currency, vat_home_minor, fx_rate, fx_as_of, fx_source, snapshot, public_token
    ) VALUES (
      p_store, e.order_id, p_edit, 'invoice', v_number, v_docno, o.currency, v_igross, v_ivat, v_inet, 'order_edit', v_today, v_supply,
      v_inv.locale, o.vat_kind,
      (v_vat_home ->> 'currency'), (v_vat_home ->> 'vatMinor')::bigint, (v_vat_home ->> 'fxRate')::numeric, (v_vat_home ->> 'asOf')::date, (v_vat_home ->> 'source'),
      v_snap, commerce.new_document_token('inv_')
    ) RETURNING id INTO v_id;
    PERFORM set_config('commerce.issuing_document', '', true);
    INSERT INTO commerce.order_events (store_id, order_id, type, data, actor)
    VALUES (p_store, e.order_id, 'invoice.issued', jsonb_build_object('invoiceId', v_id, 'number', v_docno, 'edit', e.seq), 'system');
  END IF;

  UPDATE commerce.order_edits SET documents = 'issued' WHERE id = p_edit;
  RETURN 'issued';
END;
$$;
