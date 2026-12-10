#!/usr/bin/env python3
# docs/life-pages/switch.py (site-map.md, *Part 3*). Writes Kaizena Life's switch as SQL for the Supabase tool, as Flow's was
# (docs/site-pages/switch.py), from the files the generators write and a plan read from production just before:
#
#   pnpm exec vitest run --config docs/life-pages/vitest.config.mts      # every page, the menus, the theme and the CSS
#   python3 docs/life-pages/switch.py PLAN.json OUTDIR
#
# PLAN.json names the rows (the pages' ids, the new pages' too once their drafts are saved), what is taken off, the redirects, and the
# store as last read (the theme's, the navigation's, the SEO's and each menu's md5, the menus chosen, the product layout's md5).
# OUTDIR/check.sql reads production and changes nothing: every column must be true before the switch is sent.
# OUTDIR/switch.sql is one statement (a DO block): all of it or none of it. It keeps what is live now as a published version of each page
# that has none, publishes every page, the header and the footer as the editor's Publish does, takes the old pages off as Unpublish does
# (their drafts stay), adds the redirects, writes the two menus over (keeping their ids), makes the phone bar's menu and chooses it, gives
# the store the ink theme, the site CSS, its search description and the chosen menus, and turns the wishlist heart off in its product
# layout, each with the entry the admin writes. OUTDIR/tags.txt lists the cache tags to refresh afterwards (Vercel, invalidate_by_tags).
import argparse, json, os, re, subprocess

ACCOUNT = "dc828734-4591-4e31-be9d-6bbc327a43a8"  # the store's owner
BY = "Claude: Kaizena Life's new site, the switch the owner approved"
OUT = "/tmp/kaizena-site-pages"
UUID = re.compile(r"[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}")

ap = argparse.ArgumentParser()
ap.add_argument("plan"); ap.add_argument("outdir")
a = ap.parse_args()
plan = json.load(open(a.plan))
os.makedirs(a.outdir, exist_ok=True)

def text(obj): return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
def md5_of(obj):
    s = text(obj); assert "$kz$" not in s
    out = subprocess.run(["psql", "-h", "localhost", "-U", "postgres", "-At", "-c", "select md5($kz$" + s + "$kz$::jsonb::text)"],
                         capture_output=True, text=True, env={"PGPASSWORD": "postgres", "PATH": "/usr/bin:/bin"})
    assert out.returncode == 0 and len(out.stdout.strip()) == 32, out.stderr
    return out.stdout.strip()
def lit(obj):
    s = text(obj); assert "$kz$" not in s
    return "$kz$" + s + "$kz$::jsonb"
q = lambda s: s.replace("'", "''")
def uid(v):
    assert UUID.fullmatch(v), v
    return f"'{v}'::uuid"

store = plan["store"]
S = uid(store)
pages = [dict(p, md5=md5_of(json.load(open(os.path.join(OUT, p["file"]))))) for p in plan["publish"]]
off = plan["takeOff"]
redirects = plan["redirects"]
menus = [dict(m, menu=json.load(open(os.path.join(OUT, m["file"])))) for m in plan["menus"]]
bar = json.load(open(os.path.join(OUT, plan["bar"]["file"])))
theme = json.load(open(os.path.join(OUT, plan["theme"]["file"])))
css = open(os.path.join(OUT, plan["css"]["file"])).read().strip()
assert "$css$" not in css and "<" not in css
seo = plan["seo"]
layout = plan["layout"]
main_menu = next(m for m in menus if m["role"] == "header")["id"]
footer_menu = next(m for m in menus if m["role"] == "footer")["id"]

want = ",\n    ".join(f"({uid(p['id'])}, '{p['type']}', '{q(p['slug'])}', '{p['md5']}')" for p in pages)
off_rows = ",\n    ".join(f"({uid(o['id'])}, '{o['type']}', '{q(o['slug'])}')" for o in off)
sources = ", ".join(f"'{q(r['from'])}'" for r in redirects)
redirect_rows = ",\n    ".join(f"('{q(r['from'])}', '{q(r['to'])}')" for r in redirects)
menu_guard = " and ".join(f"exists (select 1 from commerce.menus m where m.id = {uid(m['id'])} and m.store_id = {S} and md5(m.items::text) = '{m['md5']}')" for m in menus)
layout_path = "{" + ",".join(str(x) for x in layout["path"]) + "}"
layout_guard = (f"exists (select 1 from commerce.pages p where p.id = {uid(layout['id'])} and p.store_id = {S} and p.type = 'product_layout' "
                f"and md5(p.draft::text) = '{layout['md5']}' and md5(p.published::text) = '{layout['md5']}' "
                f"and p.draft #>> '{layout_path}' is null and p.draft #>> '{{{','.join(str(x) for x in layout['path'][:-1])},id}}' = '{layout['block']}')")
store_guard = (f"exists (select 1 from commerce.stores s where s.id = {S} and md5(s.theme::text) = '{plan['theme']['now']}' "
               f"and md5(coalesce(s.custom_css, '')) = '{plan['css']['now']}' and md5(s.navigation::text) = '{plan['navigation']['now']}' "
               f"and md5(s.seo::text) = '{seo['now']}' and s.header_menu_id = {uid(plan['headerMenuNow'])} and s.footer_menu_id = {uid(plan['footerMenuNow'])} "
               f"and s.navigation->'bottomMenuId' is null)")
no_bar = f"not exists (select 1 from commerce.menus m where m.store_id = {S} and m.name = '{q(bar['name'])}')"

check = f"""with want(id, type, slug, md5) as (values
    {want}
)
select
  (select count(*) from want w join commerce.pages p on p.id = w.id and p.store_id = {S} and p.type = w.type and p.slug = w.slug and md5(p.draft::text) = w.md5) = {len(pages)} as drafts_as_built,
  (select json_agg(w.slug) from want w where not exists (select 1 from commerce.pages p where p.id = w.id and md5(p.draft::text) = w.md5)) as drafts_changed,
  {store_guard} as store_as_read,
  {menu_guard} as menus_as_read,
  {no_bar} as no_bar_menu_yet,
  {layout_guard} as layout_as_read,
  not exists (select 1 from commerce.redirects r where r.store_id = {S} and r.source in ({sources})) as no_redirect_yet,
  (select count(*) from commerce.pages p where p.store_id = {S} and p.published_at is not null and (p.id, p.type, p.slug) in (values {", ".join(f"({uid(o['id'])}, '{o['type']}', '{q(o['slug'])}')" for o in off)})) = {len(off)} as old_pages_live;"""
open(os.path.join(a.outdir, "check.sql"), "w").write(check + "\n")

new_seo = "s.seo || jsonb_build_object('description', coalesce(s.seo->'description', '{}'::jsonb) || new_description)"
# Everything the switch writes from text (the menus, the theme, the CSS, the description) is held in a variable whose md5 is checked first,
# so a statement copied into the Supabase tool with a slip in it stops before it changes anything.
import hashlib
literals = [(f"menu_{n}", "jsonb", lit(m["menu"]["items"]), md5_of(m["menu"]["items"])) for n, m in enumerate(menus)]
literals += [("bar_items", "jsonb", lit(bar["items"]), md5_of(bar["items"])), ("new_theme", "jsonb", lit(theme), md5_of(theme)),
             ("new_css", "text", f"$css${css}$css$", hashlib.md5(css.encode()).hexdigest()),
             ("new_description", "jsonb", lit(seo["description"]), md5_of(seo["description"]))]
declared = "".join(f"  {name} {kind} := {value};\n" for name, kind, value, _ in literals)
checked = "".join(f"  if md5({name}::text) <> '{digest}' then raise exception 'switch: {name} is not as built'; end if;\n" for name, _, _, digest in literals)
switch = f"""do $switch$
declare
  n bigint;
  bar_id uuid;
{declared}begin
{checked}  -- The store, its menus and its product layout as read, no phone bar's menu and no redirect yet, and every draft as the generators build it.
  perform 1 where {store_guard} and {menu_guard} and {no_bar} and {layout_guard};
  if not found then raise exception 'switch: the store is not as it was read'; end if;
  if exists (select 1 from commerce.redirects r where r.store_id = {S} and r.source in ({sources})) then
    raise exception 'switch: an old address already redirects';
  end if;
  create temp table switch_want (id uuid primary key, type text not null, slug text not null, md5 text not null) on commit drop;
  insert into switch_want values
    {want};
  select count(*) into n from switch_want w join commerce.pages p on p.id = w.id and p.store_id = {S} and p.type = w.type and p.slug = w.slug
    and md5(p.draft::text) = w.md5;
  if n <> {len(pages)} then raise exception 'switch: % of {len(pages)} drafts are as built', n; end if;
  create temp table switch_off (id uuid primary key, type text not null, slug text not null) on commit drop;
  insert into switch_off values
    {off_rows};

  -- 1. What is live now, kept as a published version of every page touched that has no version holding it.
  insert into commerce.page_versions (store_id, page_id, kind, content, created_by, created_at)
  select p.store_id, p.id, 'published', p.published, '{ACCOUNT}'::uuid, clock_timestamp()
  from commerce.pages p
  where p.store_id = {S} and p.id in (select id from switch_want union all select id from switch_off union all select {uid(layout['id'])}) and p.published is not null
    and not exists (select 1 from commerce.page_versions v where v.page_id = p.id and md5(v.content::text) = md5(p.published::text));

  -- 2. Every page, the header and the footer published, as the editor's Publish does: the draft goes live, a published version, an entry.
  with pub as (
    update commerce.pages p set published = p.draft, published_at = now(), first_published_at = coalesce(p.first_published_at, now()),
      updated_at = now(), updated_by = '{ACCOUNT}'::uuid
    from switch_want w where p.id = w.id and p.store_id = {S} and md5(p.draft::text) = w.md5
    returning p.id, p.store_id, p.type, p.slug, p.draft
  ),
  kept as (
    insert into commerce.page_versions (store_id, page_id, kind, content, created_by, created_at)
    select pub.store_id, pub.id, 'published', pub.draft, '{ACCOUNT}'::uuid, clock_timestamp() from pub returning 1
  ),
  noted as (
    insert into commerce.audit_log (account_id, store_id, action, details, area, acted_by, target_type, target_id)
    select '{ACCOUNT}'::uuid, pub.store_id, 'store.' || pub.type || '_published',
      jsonb_build_object('page', pub.id, 'slug', pub.slug, 'label', pub.draft->>'title', 'by', '{q(BY)}'),
      'website', 'person', 'page', pub.id::text
    from pub returning 1
  )
  select (select count(*) from pub) + 0 * (select count(*) from kept) + 0 * (select count(*) from noted) into n;
  if n <> {len(pages)} then raise exception 'switch: % of {len(pages)} published', n; end if;

  -- 3. The old pages taken off the site as Unpublish does; their drafts stay.
  with gone as (
    update commerce.pages p set published = null, published_at = null, updated_at = now(), updated_by = '{ACCOUNT}'::uuid
    from switch_off o where p.id = o.id and p.store_id = {S} and p.type = o.type and p.slug = o.slug and p.published_at is not null
    returning p.id, p.store_id, p.type, p.slug
  ),
  noted as (
    insert into commerce.audit_log (account_id, store_id, action, details, area, acted_by, target_type, target_id)
    select '{ACCOUNT}'::uuid, gone.store_id, 'store.' || gone.type || '_unpublished', jsonb_build_object('page', gone.id, 'slug', gone.slug, 'by', '{q(BY)}'),
      'website', 'person', 'page', gone.id::text
    from gone returning 1
  )
  select (select count(*) from gone) + 0 * (select count(*) from noted) into n;
  if n <> {len(off)} then raise exception 'switch: % of {len(off)} taken off', n; end if;

  -- 4. Their addresses redirected, as the redirect editor writes one.
  with made as (
    insert into commerce.redirects (store_id, kind, source, target, origin, created_by)
    select {S}, 'manual', r.source, r.target, 'assistant', '{ACCOUNT}'::uuid
    from (values
    {redirect_rows}
    ) as r(source, target)
    returning id, store_id, source, target
  ),
  noted as (
    insert into commerce.audit_log (account_id, store_id, action, details, area, acted_by, target_type, target_id)
    select '{ACCOUNT}'::uuid, made.store_id, 'redirect.created', jsonb_build_object('from', made.source, 'to', made.target, 'by', '{q(BY)}'),
      'website', 'person', 'redirect', made.id::text
    from made returning 1
  )
  select (select count(*) from made) + 0 * (select count(*) from noted) into n;
  if n <> {len(redirects)} then raise exception 'switch: % of {len(redirects)} redirects', n; end if;

  -- 5. The two menus written over, keeping their ids (the header names the main one), and the phone bar's menu made.
{"".join(f'''  update commerce.menus m set name = '{q(m['menu']['name'])}', items = menu_{n}, updated_at = now(), updated_by = '{ACCOUNT}'::uuid
  where m.id = {uid(m['id'])} and m.store_id = {S} and md5(m.items::text) = '{m['md5']}';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'switch: the menu {q(m['menu']['name'])} was not written'; end if;
''' for n, m in enumerate(menus))}  insert into commerce.menus (store_id, name, items, created_by, updated_by)
  values ({S}, '{q(bar['name'])}', bar_items, '{ACCOUNT}'::uuid, '{ACCOUNT}'::uuid)
  returning id into bar_id;
  insert into commerce.audit_log (account_id, store_id, action, details, area, acted_by, target_type, target_id)
  select '{ACCOUNT}'::uuid, {S}, x.action, jsonb_build_object('menu', x.id, 'name', x.name, 'by', '{q(BY)}'), 'website', 'person', 'menu', x.id::text
  from (values {", ".join(f"('store.menu_updated', {uid(m['id'])}, '{q(m['menu']['name'])}')" for m in menus)}, ('store.menu_created', bar_id, '{q(bar['name'])}')) as x(action, id, name);

  -- 6. The store: the ink theme, the site CSS (the old kept as a version first), its search description, the menus chosen and the phone bar.
  insert into commerce.css_versions (store_id, css, created_by, created_at)
  select s.id, s.custom_css, '{ACCOUNT}'::uuid, clock_timestamp() from commerce.stores s
  where s.id = {S} and coalesce(s.custom_css, '') <> ''
    and s.custom_css is distinct from (select v.css from commerce.css_versions v where v.store_id = s.id order by v.created_at desc, v.id desc limit 1);
  update commerce.stores s set theme = new_theme, custom_css = new_css, seo = {new_seo},
    header_menu_id = {uid(main_menu)}, footer_menu_id = {uid(footer_menu)},
    navigation = s.navigation || jsonb_build_object('bottomMenuId', bar_id)
  where s.id = {S} and md5(s.theme::text) = '{plan['theme']['now']}' and md5(s.navigation::text) = '{plan['navigation']['now']}';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'switch: the store was not changed'; end if;
  insert into commerce.css_versions (store_id, css, created_by, created_at)
  values ({S}, new_css, '{ACCOUNT}'::uuid, clock_timestamp());
  insert into commerce.audit_log (account_id, store_id, action, details, area, acted_by) values
    ('{ACCOUNT}'::uuid, {S}, 'store.theme_updated', jsonb_build_object('base', {lit(theme.get('base'))}, 'savedId', null, 'by', '{q(BY)}'), 'website', 'person'),
    ('{ACCOUNT}'::uuid, {S}, 'store.css_saved', jsonb_build_object('length', {len(css)}, 'by', '{q(BY)}'), 'website', 'person'),
    ('{ACCOUNT}'::uuid, {S}, 'store.seo_updated', jsonb_build_object('by', '{q(BY)}'), 'website', 'person'),
    ('{ACCOUNT}'::uuid, {S}, 'store.navigation_updated', jsonb_build_object('headerMenuId', '{main_menu}', 'footerMenuId', '{footer_menu}', 'bottomMenuId', bar_id, 'by', '{q(BY)}'), 'website', 'person');

  -- 7. The product layout: its title's wishlist heart off, published as its editor does.
  with pub as (
    update commerce.pages p set draft = jsonb_set(p.draft, '{layout_path}', 'false'::jsonb), published = jsonb_set(p.draft, '{layout_path}', 'false'::jsonb),
      published_at = now(), updated_at = now(), updated_by = '{ACCOUNT}'::uuid
    where p.id = {uid(layout['id'])} and p.store_id = {S} and md5(p.draft::text) = '{layout['md5']}'
    returning p.id, p.store_id, p.slug, p.draft
  ),
  kept as (
    insert into commerce.page_versions (store_id, page_id, kind, content, created_by, created_at)
    select pub.store_id, pub.id, 'published', pub.draft, '{ACCOUNT}'::uuid, clock_timestamp() from pub returning 1
  ),
  noted as (
    insert into commerce.audit_log (account_id, store_id, action, details, area, acted_by, target_type, target_id)
    select '{ACCOUNT}'::uuid, pub.store_id, 'store.product_layout_published', jsonb_build_object('page', pub.id, 'slug', pub.slug, 'by', '{q(BY)}'),
      'website', 'person', 'page', pub.id::text
    from pub returning 1
  )
  select (select count(*) from pub) + 0 * (select count(*) from kept) + 0 * (select count(*) from noted) into n;
  if n <> 1 then raise exception 'switch: the product layout was not changed'; end if;
end
$switch$;
select (select count(*) from commerce.pages p where p.store_id = {S} and p.id in ({", ".join(f"'{p['id']}'" for p in pages)}) and md5(p.published::text) = md5(p.draft::text)) as published,
  (select count(*) from commerce.pages p where p.store_id = {S} and p.id in ({", ".join(f"'{o['id']}'" for o in off)}) and p.published is null) as taken_off,
  (select count(*) from commerce.redirects r where r.store_id = {S} and r.source in ({sources})) as redirects,
  (select md5(theme::text) = '{md5_of(theme)}' and header_menu_id = {uid(main_menu)} and footer_menu_id = {uid(footer_menu)} and navigation ? 'bottomMenuId'
     from commerce.stores where id = {S}) as store_switched;"""
open(os.path.join(a.outdir, "switch.sql"), "w").write(switch + "\n")

tags = [f"store:{plan['slug']}", f"pages:{store}", f"redirects:{store}", f"catalog:{store}", "site-from-store", "stores"]
tags += [f"page:{p['id']}" for p in pages] + [f"page:{o['id']}" for o in off] + [f"page:{layout['id']}"]
open(os.path.join(a.outdir, "tags.txt"), "w").write("\n".join(tags) + "\n")
print(json.dumps({"pages": len(pages), "takeOff": len(off), "redirects": len(redirects), "menus": len(menus), "css": len(css),
                  "check": len(check), "switch": len(switch), "tags": len(tags)}))
