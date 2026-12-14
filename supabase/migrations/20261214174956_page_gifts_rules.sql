-- Gift links (D992): a gift opens one page or article of its own store (none for Kaizena Flow's own pages), starts good, and stays as it
-- was made: its page, its token and when it ends never change. Only its stopping (once, revoked_at and revoked_by together) and its count of
-- opens (which only grows) change, and a column a foreign key clears goes to null on its own (created_by, revoked_by when the account goes).
-- Drizzle cannot express a check that reads another table.
CREATE FUNCTION commerce.page_gifts_rules() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
DECLARE
  page_store uuid;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT p.store_id INTO page_store FROM commerce.pages p WHERE p.id = NEW.page_id AND p.type IN ('page', 'article');
    IF NOT FOUND OR page_store IS DISTINCT FROM NEW.store_id THEN
      RAISE EXCEPTION 'page_gifts.page: a gift opens one of its own site''s pages or articles' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.revoked_at IS NOT NULL OR NEW.revoked_by IS NOT NULL OR NEW.opens <> 0 THEN
      RAISE EXCEPTION 'page_gifts.new: a gift starts good and unopened' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END IF;
  IF (NEW.created_by IS NOT NULL AND NEW.created_by IS DISTINCT FROM OLD.created_by)
     OR (to_jsonb(NEW) - 'revoked_at' - 'revoked_by' - 'opens' - 'created_by')
        IS DISTINCT FROM (to_jsonb(OLD) - 'revoked_at' - 'revoked_by' - 'opens' - 'created_by') THEN
    RAISE EXCEPTION 'page_gifts.fixed: a gift stays as it was made' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.opens < OLD.opens THEN
    RAISE EXCEPTION 'page_gifts.opens: a gift''s opens only grow' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS DISTINCT FROM OLD.revoked_at THEN
    RAISE EXCEPTION 'page_gifts.revoked: a stopped gift stays stopped' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.revoked_by IS NOT NULL AND NEW.revoked_by IS DISTINCT FROM OLD.revoked_by AND (OLD.revoked_at IS NOT NULL OR NEW.revoked_at IS NULL) THEN
    RAISE EXCEPTION 'page_gifts.revoked: who stopped a gift is written when it is stopped' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint

CREATE TRIGGER page_gifts_rules BEFORE INSERT OR UPDATE ON commerce.page_gifts FOR EACH ROW EXECUTE FUNCTION commerce.page_gifts_rules();
