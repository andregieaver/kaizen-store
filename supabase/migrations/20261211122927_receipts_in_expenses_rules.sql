-- A receipt added as an expense in Expenses (D957): the expense is the store's own, and when it is removed only the receipt's link to it is
-- cleared, so the receipt waits for its payment again. Drizzle cannot express a foreign key that nulls one column of two.
ALTER TABLE commerce.books_inbox ADD CONSTRAINT books_inbox_expense_fk
  FOREIGN KEY (store_id, expense_id) REFERENCES commerce.expenses (store_id, id)
  ON DELETE SET NULL (expense_id);
--> statement-breakpoint

-- The inbox's documents stay as they came (D504), with what D957 adds: while one waits, tied once to the expense it was added as; whatever
-- its state, a mailed copy of a fetched invoice's file becoming that invoice once (only its vendor, id, number, total and currency), so it
-- is not fetched again, and a column a foreign key clears going to null on its own (`expense_id` when the expense goes, `decided_by` when
-- the account does). Never deleted.
CREATE OR REPLACE FUNCTION commerce.books_inbox_fixed() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
DECLARE
  cleared jsonb := '{}'::jsonb;
  vendor_facts text[] := ARRAY['source', 'external_id', 'document_number', 'amount_minor', 'currency'];
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'books_inbox.fixed: a document of the inbox is never deleted' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.expense_id IS NULL AND OLD.expense_id IS NOT NULL THEN cleared := cleared || jsonb_build_object('expense_id', null); END IF;
  IF NEW.decided_by IS NULL AND OLD.decided_by IS NOT NULL THEN cleared := cleared || jsonb_build_object('decided_by', null); END IF;
  IF cleared <> '{}'::jsonb AND to_jsonb(NEW) = to_jsonb(OLD) || cleared THEN
    RETURN NEW;
  END IF;
  IF OLD.external_id IS NULL AND NEW.external_id IS NOT NULL AND (to_jsonb(NEW) - vendor_facts) = (to_jsonb(OLD) - vendor_facts) THEN
    RETURN NEW;
  END IF;
  IF OLD.status <> 'waiting'
     OR (OLD.expense_id IS NOT NULL AND NEW.expense_id IS DISTINCT FROM OLD.expense_id)
     OR (to_jsonb(NEW) - 'status' - 'entry_id' - 'decided_at' - 'decided_by' - 'expense_id')
        IS DISTINCT FROM (to_jsonb(OLD) - 'status' - 'entry_id' - 'decided_at' - 'decided_by' - 'expense_id') THEN
    RAISE EXCEPTION 'books_inbox.fixed: a document changes only when it is used or set aside, once' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
