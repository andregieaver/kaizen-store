-- Work is named Income (D952): the plan comparison's feature says so too. Only its name changes; `PLAN_WORDS_NB` holds the Norwegian of
-- both the old and the new name, so the page reads well before and after the deploy.
update commerce.plan_features
set name = 'Income: time, tasks and invoicing', updated_at = now()
where id = 'a9a5de38-d453-4cb3-9755-9dd686425703' and name = 'Work: time, tasks and invoicing';
