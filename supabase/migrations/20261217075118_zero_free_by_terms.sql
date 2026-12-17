-- What a store's tags and categories say about a price of nothing (D913, D1036): for each product of p_store whose tags or categories
-- say whether it shows as Free, their answer, as commerce.zero_shows_free() reads it: its tags' (the amount winning where they disagree),
-- else its categories' (each category's nearest setting, its own or a parent's, at most ten levels up, the amount winning again). A
-- listing reads it once for its cards, as coalesce(the product's own, this, the store's, Free), instead of commerce.zero_shows_free()
-- once per card. Only the terms that say something are followed to their products: in a store whose terms say nothing it is empty.
CREATE FUNCTION commerce.zero_free_by_terms(p_store uuid) RETURNS TABLE (product_id uuid, zero_free boolean)
    LANGUAGE sql STABLE
    SET search_path TO ''
    ROWS 10
    AS $$
  WITH RECURSIVE up (id, parent_id, setting, depth) AS (
    SELECT t.id, t.parent_id, t.zero_free, 0
      FROM commerce.terms t
     WHERE t.store_id = p_store AND t.content_type = 'product' AND t.kind = 'category'
    UNION ALL
    SELECT up.id, parent.parent_id, parent.zero_free, up.depth + 1
      FROM up JOIN commerce.terms parent ON parent.store_id = p_store AND parent.id = up.parent_id
     WHERE up.setting IS NULL AND up.depth < 10
  ),
  said (term_id, kind, setting) AS (
    SELECT up.id, 'category', up.setting FROM up WHERE up.setting IS NOT NULL
    UNION ALL
    SELECT t.id, 'tag', t.zero_free
      FROM commerce.terms t
     WHERE t.store_id = p_store AND t.content_type = 'product' AND t.kind = 'tag' AND t.zero_free IS NOT NULL
  )
  SELECT pt.product_id,
         coalesce(bool_and(said.setting) FILTER (WHERE said.kind = 'tag'), bool_and(said.setting) FILTER (WHERE said.kind = 'category'))
    FROM said
    JOIN commerce.product_terms pt ON pt.store_id = p_store AND pt.content_type = 'product' AND pt.term_id = said.term_id
   GROUP BY pt.product_id
$$;
