-- Demo stores (D1045): at the owner's word (17 December 2026), Kaizena Flow's real stores are KaizenaLabs, Human Web, Kaizena Flow and
-- Kaizena Life; every other owner's store is a demo store, and so is the test workspace. Templates, store templates and sandboxes are
-- their own kinds and stay as they are. Where these stores are not (a test database, CI), nothing changes.
update commerce.stores set demo = true
 where slug in ('test-store', 'store-to-delete', 'dev', 'dev-store-2', 'ws-9d1b31f182ee')
   and not (is_template or starter or sandbox or house);
