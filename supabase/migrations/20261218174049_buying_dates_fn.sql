-- Whether products can be bought now by the dates their showrooms say (D1053): a row for each of `p_products` that a published showroom with
-- dates lists, none for any other, so a store with no such page (nearly every store) is answered after one look at a small index.
-- A showroom lists a product as its grid does (`gridScope()`, `inTerms()`): in one of its categories or a category below it, and with one of
-- its tags, a category or tag filled by rules by its rules; a category or tag deleted since lists nothing. `open` while the dates of one of
-- those showrooms hold now; while none does, `opens` is the next date one opens (null when all have ended); while open, `until` is the last
-- date an open one ends (null when one has no end). A page test's variant sets no dates: the page's own do. Dates are compared as text, in
-- the one form `commerce.page_buy_windows()` keeps. Asked once for a list of products, never once a row. In PL/pgSQL, which keeps its plans
-- for the connection; and with JIT off inside, which where a server has it on compiled this query for a second on every call.
CREATE FUNCTION commerce.buying_dates(p_store uuid, p_products uuid[]) RETURNS TABLE(product_id uuid, open boolean, opens text, until text)
    LANGUAGE plpgsql STABLE
    SET search_path TO ''
    SET jit TO 'off'
    AS $$
#variable_conflict use_column
BEGIN
  -- Nearly every store has no such page: one look at a small index, and nothing more is asked.
  IF NOT EXISTS (SELECT 1 FROM commerce.pages pg WHERE pg.store_id = p_store AND pg.buy_windows IS NOT NULL AND pg.type <> 'variant') THEN
    RETURN;
  END IF;
  RETURN QUERY
  with recursive win as materialized (
    select pg.id as page_id, w.ord, w.value -> 'categories' as categories, w.value -> 'tags' as tags,
           (w.value ->> 'opens') collate "C" as opens, (w.value ->> 'until') collate "C" as until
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
  ), covered as (
    select pr.id as product_id, win.opens, win.until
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
                      or (tag.rules is not null and commerce.product_matches_rules(p_store, pr.id, tag.rules)))))
  ), said as (
    select c.product_id, c.opens, c.until, n.at,
           (c.opens is null or c.opens <= n.at) and (c.until is null or n.at < c.until) as open
      from covered c
     cross join (select to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') collate "C" as at) n
  )
  select s.product_id,
         bool_or(s.open),
         min(s.opens) filter (where s.opens > s.at),
         case when bool_or(s.open and s.until is null) then null else max(s.until) filter (where s.open) end
    from said s
   group by s.product_id;
END;
$$;
