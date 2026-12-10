#!/usr/bin/env python3
# docs/labs-pages/publish.py (site-map.md, *Publishing phase 1*). Writes the one statement that puts KaizenaLabs' daylight look live, as
# Kaizena Life's switch did (docs/life-pages/switch.py), from the files the generators write and the store as read from production just before:
#
#   pnpm exec vitest run --config docs/labs-pages/vitest.config.mts     # the pages, the chrome, the menus, the theme and the CSS
#   python3 docs/labs-pages/publish.py PLAN.json OUTDIR
#
# The drafts are saved first, each with save-page.py (README in docs/site-pages); this statement then checks every draft is as built, the
# store and its menus as read, keeps what is live as a published version, publishes the pages, the header and the footer as the editor's
# Publish does, writes the two menus over (their ids kept), and gives the store the daylight theme and the site CSS (the old CSS kept as a
# version), each with the entry the admin writes. One DO block: all of it or none of it. OUTDIR/tags.txt lists the cache tags to refresh.
import argparse, hashlib, json, os, re, subprocess

ACCOUNT = "dc828734-4591-4e31-be9d-6bbc327a43a8"  # the owner account the drafts of December 2026 were saved as
BY = "Claude: KaizenaLabs by daylight, phase 1 the owner asked to see live"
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

S = uid(plan["store"])
pages = [dict(p, md5=md5_of(json.load(open(os.path.join(OUT, p["file"]))))) for p in plan["publish"]]
menus = [dict(m, menu=json.load(open(os.path.join(OUT, m["file"])))) for m in plan["menus"]]
theme = json.load(open(os.path.join(OUT, plan["theme"]["file"])))
css = open(os.path.join(OUT, plan["css"]["file"])).read().strip()
assert "$css$" not in css and "<" not in css

want = ",\n    ".join(f"({uid(p['id'])}, '{p['type']}', '{q(p['slug'])}', '{p['md5']}')" for p in pages)
menu_guard = " and ".join(f"exists (select 1 from commerce.menus m where m.id = {uid(m['id'])} and m.store_id = {S} and md5(m.items::text) = '{m['md5']}')" for m in menus)
store_guard = (f"exists (select 1 from commerce.stores s where s.id = {S} and md5(s.theme::text) = '{plan['theme']['now']}' "
               f"and md5(coalesce(s.custom_css, '')) = '{plan['css']['now']}' and s.header_id = {uid(plan['headerId'])} and s.footer_id = {uid(plan['footerId'])})")

check = f"""with want(id, type, slug, md5) as (values
    {want}
)
select
  (select count(*) from want w join commerce.pages p on p.id = w.id and p.store_id = {S} and p.type = w.type and p.slug = w.slug and md5(p.draft::text) = w.md5) = {len(pages)} as drafts_as_built,
  (select json_agg(w.slug) from want w where not exists (select 1 from commerce.pages p where p.id = w.id and md5(p.draft::text) = w.md5)) as drafts_not_yet,
  {store_guard} as store_as_read,
  {menu_guard} as menus_as_read;"""
open(os.path.join(a.outdir, "check.sql"), "w").write(check + "\n")

# Everything written from text is held in a variable whose md5 is checked first, so a slip in copying stops it before it changes anything.
literals = [(f"menu_{n}", "jsonb", lit(m["menu"]["items"]), md5_of(m["menu"]["items"])) for n, m in enumerate(menus)]
literals += [("new_theme", "jsonb", lit(theme), md5_of(theme)), ("new_css", "text", f"$css${css}$css$", hashlib.md5(css.encode()).hexdigest())]
declared = "".join(f"  {name} {kind} := {value};\n" for name, kind, value, _ in literals)
checked = "".join(f"  if md5({name}::text) <> '{digest}' then raise exception 'publish: {name} is not as built'; end if;\n" for name, _, _, digest in literals)
publish = f"""do $publish$
declare
  n bigint;
{declared}begin
{checked}  -- The store and its menus as read, and every draft as the generators build it.
  perform 1 where {store_guard} and {menu_guard};
  if not found then raise exception 'publish: the store is not as it was read'; end if;
  create temp table publish_want (id uuid primary key, type text not null, slug text not null, md5 text not null) on commit drop;
  insert into publish_want values
    {want};
  select count(*) into n from publish_want w join commerce.pages p on p.id = w.id and p.store_id = {S} and p.type = w.type and p.slug = w.slug
    and md5(p.draft::text) = w.md5;
  if n <> {len(pages)} then raise exception 'publish: % of {len(pages)} drafts are as built', n; end if;

  -- 1. What is live now, kept as a published version of every page that has no version holding it.
  insert into commerce.page_versions (store_id, page_id, kind, content, created_by, created_at)
  select p.store_id, p.id, 'published', p.published, '{ACCOUNT}'::uuid, clock_timestamp()
  from commerce.pages p
  where p.store_id = {S} and p.id in (select id from publish_want) and p.published is not null
    and not exists (select 1 from commerce.page_versions v where v.page_id = p.id and md5(v.content::text) = md5(p.published::text));

  -- 2. Every page, the header and the footer published, as the editor's Publish does: the draft goes live, a published version, an entry.
  with pub as (
    update commerce.pages p set published = p.draft, published_at = now(), first_published_at = coalesce(p.first_published_at, now()),
      updated_at = now(), updated_by = '{ACCOUNT}'::uuid
    from publish_want w where p.id = w.id and p.store_id = {S} and md5(p.draft::text) = w.md5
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
  if n <> {len(pages)} then raise exception 'publish: % of {len(pages)} published', n; end if;

  -- 3. The two menus written over, keeping their ids (the header and the store name them).
{"".join(f'''  update commerce.menus m set name = '{q(m['menu']['name'])}', items = menu_{n}, updated_at = now(), updated_by = '{ACCOUNT}'::uuid
  where m.id = {uid(m['id'])} and m.store_id = {S} and md5(m.items::text) = '{m['md5']}';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'publish: the menu {q(m['menu']['name'])} was not written'; end if;
''' for n, m in enumerate(menus))}  insert into commerce.audit_log (account_id, store_id, action, details, area, acted_by, target_type, target_id)
  select '{ACCOUNT}'::uuid, {S}, 'store.menu_updated', jsonb_build_object('menu', x.id, 'name', x.name, 'by', '{q(BY)}'), 'website', 'person', 'menu', x.id::text
  from (values {", ".join(f"({uid(m['id'])}, '{q(m['menu']['name'])}')" for m in menus)}) as x(id, name);

  -- 4. The store: the daylight theme and the site CSS, the old CSS kept as a version first.
  insert into commerce.css_versions (store_id, css, created_by, created_at)
  select s.id, s.custom_css, '{ACCOUNT}'::uuid, clock_timestamp() from commerce.stores s
  where s.id = {S} and coalesce(s.custom_css, '') <> ''
    and s.custom_css is distinct from (select v.css from commerce.css_versions v where v.store_id = s.id order by v.created_at desc, v.id desc limit 1);
  update commerce.stores s set theme = new_theme, custom_css = new_css
  where s.id = {S} and md5(s.theme::text) = '{plan['theme']['now']}' and md5(coalesce(s.custom_css, '')) = '{plan['css']['now']}';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'publish: the store was not changed'; end if;
  insert into commerce.css_versions (store_id, css, created_by, created_at)
  values ({S}, new_css, '{ACCOUNT}'::uuid, clock_timestamp());
  insert into commerce.audit_log (account_id, store_id, action, details, area, acted_by) values
    ('{ACCOUNT}'::uuid, {S}, 'store.theme_updated', jsonb_build_object('base', {lit(theme.get('base'))}, 'savedId', null, 'by', '{q(BY)}'), 'website', 'person'),
    ('{ACCOUNT}'::uuid, {S}, 'store.css_saved', jsonb_build_object('length', {len(css)}, 'by', '{q(BY)}'), 'website', 'person');
end
$publish$;
select (select count(*) from commerce.pages p where p.store_id = {S} and p.id in ({", ".join(f"'{p['id']}'" for p in pages)}) and md5(p.published::text) = md5(p.draft::text)) as published,
  (select md5(theme::text) = '{md5_of(theme)}' and md5(custom_css) = '{hashlib.md5(css.encode()).hexdigest()}' from commerce.stores where id = {S}) as store_by_daylight,
  (select count(*) from commerce.menus m where m.store_id = {S} and m.id in ({", ".join(f"'{m['id']}'" for m in menus)}) and m.updated_by = '{ACCOUNT}'::uuid) as menus;"""
open(os.path.join(a.outdir, "publish.sql"), "w").write(publish + "\n")

tags = [f"store:{plan['slug']}", f"store-id:{plan['store']}", f"pages:{plan['store']}", f"menus:{plan['store']}", "site-from-store", "stores"]
tags += [f"page:{p['id']}" for p in pages]
assert len(tags) <= 16
open(os.path.join(a.outdir, "tags.txt"), "w").write("\n".join(tags) + "\n")
print(json.dumps({"pages": len(pages), "menus": len(menus), "css": len(css), "check": len(check), "publish": len(publish), "tags": len(tags)}))
