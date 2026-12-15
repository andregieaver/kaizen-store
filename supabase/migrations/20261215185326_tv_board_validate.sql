-- The TV board (D1014): checks the kind of page on every visit (D569: added not valid in the file before, so its lock was let go; a
-- validation reads the table without blocking writes). Rows before the column are null, which the check allows.
ALTER TABLE "commerce"."visits" VALIDATE CONSTRAINT "visits_last_kind";
