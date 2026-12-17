-- Each person's list or board (D1040, 17 December 2026): the view moves from the list to the person. Whoever could open a list stored
-- as a board keeps seeing a board, so nobody's page changes under them on the day; from here each switches for themselves.
insert into commerce.checklist_views (store_id, checklist_id, account_id)
select c.store_id, c.id, m.account_id
from commerce.checklists c
join commerce.store_members m on m.store_id = c.store_id and m.disabled_at is null
where c.view = 'board'
on conflict do nothing;
