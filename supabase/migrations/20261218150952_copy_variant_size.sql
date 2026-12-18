-- A copied store keeps each variant's own size and frame (D1050). clone_store() and duplicate_store() name every column they copy
-- (their rows are made by clone_store_rows() and duplicate_store_rows(), D911), so the two wrappers are written again as they were,
-- with one statement more: the size of each copied variant, read from the variant it was copied from. Both name a copied row
-- commerce.clone_id(new store, old id), so no map is needed. Callers keep calling the same names with the same arguments.

CREATE OR REPLACE FUNCTION commerce.clone_store(p_template_id uuid, p_slug text, p_name text, p_owner_id uuid) RETURNS uuid
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
DECLARE
  v_store uuid;
BEGIN
  v_store := commerce.clone_store_rows(p_template_id, p_slug, p_name, p_owner_id);
  -- Each purchase option for one variant (D911) on the copy of that variant.
  UPDATE commerce.selling_plans np
     SET variant_id = commerce.clone_id(v_store, sp.variant_id)
    FROM commerce.selling_plans sp
   WHERE sp.store_id = p_template_id AND sp.variant_id IS NOT NULL
     AND np.store_id = v_store AND np.id = commerce.clone_id(v_store, sp.id)
     AND EXISTS (
       SELECT 1 FROM commerce.product_variants nv
        WHERE nv.store_id = v_store AND nv.id = commerce.clone_id(v_store, sp.variant_id)
     );
  -- Each variant's own size and frame (D1050) on its copy.
  UPDATE commerce.product_variants nv
     SET width_mm = v.width_mm, height_mm = v.height_mm, framed = v.framed
    FROM commerce.product_variants v
   WHERE v.store_id = p_template_id AND v.width_mm IS NOT NULL
     AND nv.store_id = v_store AND nv.id = commerce.clone_id(v_store, v.id);
  RETURN v_store;
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION commerce.duplicate_store(
  p_source uuid, p_slug text, p_name text, p_owner uuid,
  p_page_ids uuid[] DEFAULT NULL::uuid[], p_product_ids uuid[] DEFAULT NULL::uuid[], p_post_ids uuid[] DEFAULT NULL::uuid[]
) RETURNS uuid
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
DECLARE
  v_store uuid;
BEGIN
  v_store := commerce.duplicate_store_rows(p_source, p_slug, p_name, p_owner, p_page_ids, p_product_ids, p_post_ids);
  -- Each purchase option for one variant (D911) on the copy of that variant; an option is copied only with its product.
  UPDATE commerce.selling_plans np
     SET variant_id = commerce.clone_id(v_store, sp.variant_id)
    FROM commerce.selling_plans sp
   WHERE sp.store_id = p_source AND sp.variant_id IS NOT NULL
     AND np.store_id = v_store AND np.id = commerce.clone_id(v_store, sp.id)
     AND EXISTS (
       SELECT 1 FROM commerce.product_variants nv
        WHERE nv.store_id = v_store AND nv.id = commerce.clone_id(v_store, sp.variant_id)
     );
  -- Each variant's own size and frame (D1050) on its copy; a variant is copied only with its product.
  UPDATE commerce.product_variants nv
     SET width_mm = v.width_mm, height_mm = v.height_mm, framed = v.framed
    FROM commerce.product_variants v
   WHERE v.store_id = p_source AND v.width_mm IS NOT NULL
     AND nv.store_id = v_store AND nv.id = commerce.clone_id(v_store, v.id);
  RETURN v_store;
END;
$$;
