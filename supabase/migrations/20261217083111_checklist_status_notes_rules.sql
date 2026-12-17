-- A task's status updates (D1037): the rule the database keeps.
--   The task carries its newest status update (`checklist_items.status_note`, `status_note_at`), so a list draws the line under each
--   title without a join. It is copied here on every insert and delete of an update, never by the app: deleting the newest shows the one
--   before it, deleting the last clears the line, and the AI manager and the API get the rule as the screens do. The task's `updated_at`
--   moves with it, so a teammate's open list (P4.10's fingerprint) is drawn again.

CREATE FUNCTION commerce.checklist_item_status_notes_latest()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_store uuid := COALESCE(NEW.store_id, OLD.store_id);
  v_item uuid := COALESCE(NEW.item_id, OLD.item_id);
  v_body text;
  v_at timestamptz;
BEGIN
  -- The newest left; none clears the line.
  SELECT n.body, n.created_at INTO v_body, v_at
    FROM commerce.checklist_item_status_notes n
   WHERE n.store_id = v_store AND n.item_id = v_item
   ORDER BY n.created_at DESC, n.id DESC
   LIMIT 1;
  -- A task deleted with its updates (the cascade) is not found here, and nothing is written.
  UPDATE commerce.checklist_items i
     SET status_note = v_body, status_note_at = v_at, updated_at = now()
   WHERE i.store_id = v_store AND i.id = v_item
     AND (i.status_note IS DISTINCT FROM v_body OR i.status_note_at IS DISTINCT FROM v_at);
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER checklist_item_status_notes_latest AFTER INSERT OR DELETE ON commerce.checklist_item_status_notes
  FOR EACH ROW EXECUTE FUNCTION commerce.checklist_item_status_notes_latest();
