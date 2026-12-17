-- Human Web's books start over on 1 January 2027 (D1043): once, at the owner's word (17 December 2026), its books open on that day and
-- everything of its income and expenses dated before it goes: the books' entries, their counters, comparisons and what waited; the two
-- bank files and their lines (and what Expenses had sorted on them); the Work invoices issued before 2027, with their lines, payments,
-- credit notes, losses and events; and the 2026 expense budget. Tripletex keeps the official books, and nothing there is touched: the
-- record of the credit note sent there (`tripletex_sync`) stays. Clients and the two drafts stay.
--
-- The rules that keep posted entries, issued invoices and their events for good are switched off for this transaction only, and on again
-- before it ends, so no other store and no later write is ever without them. Where Human Web or its 2026 book is not (a test database,
-- CI), nothing is done.
do $$
declare
  v_store uuid;
  v_book uuid;
  v_counts jsonb := '{}'::jsonb;
  v_n bigint;
begin
  select s.id into v_store from commerce.stores s where s.slug = 'human-web';
  if v_store is null then
    return;
  end if;
  select b.id into v_book from commerce.ledger_books b
   where b.store_id = v_store and b.closed_on is null and b.opened_on = date '2026-01-01' and b.locked_through is null;
  if v_book is null then
    return;
  end if;

  alter table commerce.ledger_books disable trigger ledger_books_rules;
  alter table commerce.ledger_entries disable trigger ledger_entries_fixed;
  alter table commerce.ledger_lines disable trigger ledger_lines_fixed;
  alter table commerce.ledger_counters disable trigger ledger_counters_fixed;
  alter table commerce.work_invoices disable trigger work_invoices_guard;
  alter table commerce.work_invoice_lines disable trigger work_invoice_lines_guard;
  alter table commerce.work_invoice_payments disable trigger work_invoice_payments_append_only;
  alter table commerce.work_credit_notes disable trigger work_credit_notes_append_only;
  alter table commerce.work_invoice_losses disable trigger work_invoice_losses_append_only;
  alter table commerce.work_events disable trigger work_events_append_only;

  -- The bank's lines before 2027 (Expenses' sorting of them goes with them, by cascade), then the files left without lines.
  delete from commerce.bank_lines where store_id = v_store and booked_on < date '2027-01-01';
  get diagnostics v_n = row_count;
  v_counts := v_counts || jsonb_build_object('bank_lines', v_n);
  delete from commerce.bank_statements st
   where st.store_id = v_store
     and not exists (select 1 from commerce.bank_lines l where l.store_id = st.store_id and l.statement_id = st.id);
  get diagnostics v_n = row_count;
  v_counts := v_counts || jsonb_build_object('bank_statements', v_n);

  -- The books: what was compared or waited, every entry dated before 2027 with its lines, and the counters of those years.
  delete from commerce.ledger_comparisons where store_id = v_store and book_id = v_book;
  delete from commerce.ledger_waiting where store_id = v_store and book_id = v_book;
  delete from commerce.ledger_lines l
   using commerce.ledger_entries e
   where e.store_id = v_store and e.book_id = v_book and e.entry_date < date '2027-01-01'
     and l.store_id = e.store_id and l.entry_id = e.id;
  delete from commerce.ledger_entries where store_id = v_store and book_id = v_book and entry_date < date '2027-01-01';
  get diagnostics v_n = row_count;
  v_counts := v_counts || jsonb_build_object('ledger_entries', v_n);
  delete from commerce.ledger_counters where store_id = v_store and book_id = v_book and year < 2027;
  delete from commerce.ledger_budgets where store_id = v_store and book_id = v_book and year < 2027;
  update commerce.ledger_books set opened_on = date '2027-01-01', checked_at = null, behind = false, updated_at = now()
   where id = v_book and store_id = v_store;

  -- Income: the Work invoices issued before 2027 and everything hanging on them. Drafts have no issue day and stay.
  create temporary table human_web_gone on commit drop as
    select i.id from commerce.work_invoices i where i.store_id = v_store and i.issued_on < date '2027-01-01';
  delete from commerce.work_invoice_payments p using human_web_gone g where p.store_id = v_store and p.invoice_id = g.id;
  delete from commerce.work_invoice_losses x using human_web_gone g where x.store_id = v_store and x.invoice_id = g.id;
  delete from commerce.work_credit_notes c using human_web_gone g where c.store_id = v_store and c.invoice_id = g.id;
  delete from commerce.work_invoice_lines l using human_web_gone g where l.store_id = v_store and l.invoice_id = g.id;
  delete from commerce.work_events e using human_web_gone g where e.store_id = v_store and e.entity_type = 'invoice' and e.entity_id = g.id;
  delete from commerce.work_invoices i using human_web_gone g where i.store_id = v_store and i.id = g.id;
  get diagnostics v_n = row_count;
  v_counts := v_counts || jsonb_build_object('work_invoices', v_n);

  -- Expenses: the budgets of the years before (their items go by cascade).
  delete from commerce.expense_budgets where store_id = v_store and year < 2027;
  get diagnostics v_n = row_count;
  v_counts := v_counts || jsonb_build_object('expense_budgets', v_n);

  alter table commerce.ledger_books enable trigger ledger_books_rules;
  alter table commerce.ledger_entries enable trigger ledger_entries_fixed;
  alter table commerce.ledger_lines enable trigger ledger_lines_fixed;
  alter table commerce.ledger_counters enable trigger ledger_counters_fixed;
  alter table commerce.work_invoices enable trigger work_invoices_guard;
  alter table commerce.work_invoice_lines enable trigger work_invoice_lines_guard;
  alter table commerce.work_invoice_payments enable trigger work_invoice_payments_append_only;
  alter table commerce.work_credit_notes enable trigger work_credit_notes_append_only;
  alter table commerce.work_invoice_losses enable trigger work_invoice_losses_append_only;
  alter table commerce.work_events enable trigger work_events_append_only;

  insert into commerce.audit_log (account_id, store_id, action, details)
  values (null, v_store, 'work.ledger_books_started_over', jsonb_build_object('bookId', v_book, 'openedOn', '2027-01-01', 'decision', 'D1043') || v_counts);
end
$$;
