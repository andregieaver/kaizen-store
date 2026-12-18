-- The dates a published page's showrooms say their works can be bought between (D1053): one entry for each showroom that names a date and a
-- category or tag, as `{block, categories, tags, opens, until}`; null for a page with none, which is nearly every page. A showroom of every
-- product keeps no dates here: a date on it would close the whole store, so the builder asks for a category or a tag first. A date is kept
-- only as the builder writes it (`2026-12-20T17:00:00.000Z`), so `commerce.buying_dates()` compares the dates as text and no cast can fail on
-- what a page holds. A page's translations repeat its showrooms: each is kept once.
CREATE FUNCTION commerce.page_buy_windows(p jsonb) RETURNS jsonb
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
             ) as win
        from jsonb_path_query(p, 'strict $.** ? (@.type == "showroom")') as b(value)
    ) w
   where (w.win ->> 'opens' is not null or w.win ->> 'until' is not null)
     and (jsonb_array_length(w.win -> 'categories') > 0 or jsonb_array_length(w.win -> 'tags') > 0)
$$;
