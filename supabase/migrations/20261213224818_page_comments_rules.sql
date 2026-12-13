-- Comments on a page (D975): a comment belongs to its page's store (none for Kaizena Flow's own pages), a client's comment to a link of
-- that same page, and its words, its page and who wrote it stay as they were written. Only its resolving changes (resolved_at and
-- resolved_by, both ways), and a column a foreign key clears goes to null on its own (author_id, link_id, resolved_by when the account or
-- the link goes). Drizzle cannot express a check that reads another table.
CREATE FUNCTION commerce.page_comments_rules() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
DECLARE
  page_store uuid;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT p.store_id INTO page_store FROM commerce.pages p WHERE p.id = NEW.page_id;
    IF NOT FOUND OR page_store IS DISTINCT FROM NEW.store_id THEN
      RAISE EXCEPTION 'page_comments.page: a comment belongs to its page''s store' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.link_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM commerce.preview_links l WHERE l.id = NEW.link_id AND l.store_id = NEW.store_id AND l.page_id = NEW.page_id
    ) THEN
      RAISE EXCEPTION 'page_comments.link: a client''s comment comes through a link to the same page' USING ERRCODE = 'check_violation';
    END IF;
    IF (NEW.link_id IS NULL) <> (NEW.guest_name IS NULL) OR (NEW.guest_name IS NULL) = (NEW.author_id IS NULL) THEN
      RAISE EXCEPTION 'page_comments.who: a comment is a team member''s or a named client''s through a link' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END IF;
  IF (NEW.author_id IS NOT NULL AND NEW.author_id IS DISTINCT FROM OLD.author_id)
     OR (NEW.link_id IS NOT NULL AND NEW.link_id IS DISTINCT FROM OLD.link_id)
     OR (to_jsonb(NEW) - 'resolved_at' - 'resolved_by' - 'author_id' - 'link_id')
        IS DISTINCT FROM (to_jsonb(OLD) - 'resolved_at' - 'resolved_by' - 'author_id' - 'link_id') THEN
    RAISE EXCEPTION 'page_comments.fixed: a comment''s words, page and writer stay as they were written' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint

CREATE TRIGGER page_comments_rules BEFORE INSERT OR UPDATE ON commerce.page_comments FOR EACH ROW EXECUTE FUNCTION commerce.page_comments_rules();
