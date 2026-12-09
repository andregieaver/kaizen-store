#!/usr/bin/env python3
# docs/site-pages/switch.py (README.md, *The switch*). Writes the switch as SQL for the Supabase tool, from the plan switch.test.ts writes:
#
#   pnpm exec vitest run --config docs/site-pages/vitest.config.mts docs/site-pages   # every page, then the plan
#   python3 docs/site-pages/switch.py OUTDIR --theme MD5 --css MD5 --menu-now ID
#
# OUTDIR/check.sql reads production and changes nothing: every draft as the generators build it (md5 of each page file, worked out by the
# local Postgres), the store as last read, no redirect yet from an old address, and the theme the switch will leave. Send it first; every
# column must be true, and its new_theme is the --new-theme the switch is written with (run again with it).
# OUTDIR/switch.sql is one statement (a DO block): all of it or none of it. It keeps what is live now as a published version of each page
# that has none (so any page can be taken back from its history), publishes every page as the editor's Publish does, takes the merged
# pages off as Unpublish does (their drafts stay), adds the redirects, and gives the store the ink theme, the site CSS and the new menu,
# each with the entry the admin writes. OUTDIR/tags.txt lists the cache tags to refresh afterwards (Vercel, invalidate_by_tags).
import argparse, json, os, subprocess

ACCOUNT = "dc828734-4591-4e31-be9d-6bbc327a43a8"
PLAN = os.path.join("/tmp", "kaizena-site-pages", "switch-plan.json")

ap = argparse.ArgumentParser()
ap.add_argument("outdir")
ap.add_argument("--theme", required=True, help="md5(theme::text) of the house store now")
ap.add_argument("--css", required=True, help="md5(coalesce(custom_css, '')) of the house store now")
ap.add_argument("--menu-now", required=True, help="the store's header_menu_id now")
ap.add_argument("--new-theme", help="md5 of the theme after the switch, from check.sql's new_theme; without it only check.sql is written")
ap.add_argument("--plan", default=PLAN)
a = ap.parse_args()
plan = json.load(open(a.plan))
os.makedirs(a.outdir, exist_ok=True)

def text(obj): return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
def md5_of_file(path):
    s = text(json.load(open(path))); assert "$kz$" not in s
    out = subprocess.run(["psql", "-h", "localhost", "-U", "postgres", "-At", "-c", "select md5($kz$" + s + "$kz$::jsonb::text)"],
                         capture_output=True, text=True, env={"PGPASSWORD": "postgres", "PATH": "/usr/bin:/bin"})
    assert out.returncode == 0 and len(out.stdout.strip()) == 32, out.stderr
    return out.stdout.strip()
q = lambda s: s.replace("'", "''")

house = plan["house"]
rows = [dict(p, owner=house, md5=md5_of_file(p["file"])) for p in plan["publish"]]
rows += [dict(p, type="page", owner=None, md5=md5_of_file(p["file"])) for p in plan["publishPlatform"]]
css = open(plan["css"]).read().strip()
assert "$css$" not in css and "<" not in css
ink = text(plan["ink"])
theme_expr = (f"jsonb_set(jsonb_set(jsonb_set(jsonb_set(s.theme, '{{settings,mode}}', '\"dark\"'), '{{settings,light}}', '{ink}'::jsonb), "
              f"'{{settings,dark}}', '{ink}'::jsonb), '{{settings,fonts,heading}}', to_jsonb('{q(plan['heading'])}'::text))")
want = ",\n    ".join(f"('{r['id']}'::uuid, {('null' if r['owner'] is None else repr(r['owner']) + '::uuid')}, '{r['type']}', '{q(r['slug'])}', '{r['md5']}')" for r in rows)
off = ",\n    ".join(f"('{r['id']}'::uuid, '{q(r['slug'])}')" for r in plan["takeOff"])
redirects = ",\n    ".join(f"('{q(r['from'])}', '{q(r['to'])}')" for r in plan["redirects"])
sources = ", ".join(f"'{q(r['from'])}'" for r in plan["redirects"])

check = f"""with want(id, owner, type, slug, md5) as (values
    {want}
)
select
  (select count(*) from want w join commerce.pages p on p.id = w.id and p.type = w.type and p.slug = w.slug
     and (p.store_id = w.owner or (p.store_id is null and w.owner is null)) and md5(p.draft::text) = w.md5) = {len(rows)} as drafts_as_built,
  (select json_agg(w.slug) from want w where not exists (select 1 from commerce.pages p where p.id = w.id and md5(p.draft::text) = w.md5)) as drafts_changed,
  exists (select 1 from commerce.stores s where s.id = '{house}'::uuid and md5(s.theme::text) = '{a.theme}' and md5(coalesce(s.custom_css, '')) = '{a.css}'
    and s.header_menu_id = '{a.menu_now}'::uuid) as store_as_read,
  exists (select 1 from commerce.menus m where m.id = '{plan['menu']}'::uuid and m.store_id = '{house}'::uuid) as menu_there,
  not exists (select 1 from commerce.redirects r where r.store_id = '{house}'::uuid and r.source in ({sources})) as no_redirect_yet,
  (select count(*) from commerce.pages p where p.store_id = '{house}'::uuid and p.id in (select id from (values {", ".join(f"('{r['id']}'::uuid)" for r in plan['takeOff'])}) v(id)) and p.published_at is not null) = {len(plan['takeOff'])} as merged_live,
  (select md5(({theme_expr})::text) from commerce.stores s where s.id = '{house}'::uuid) as new_theme;"""
open(os.path.join(a.outdir, "check.sql"), "w").write(check)

tags = [f"store:kaizenaflow", f"pages:{house}", "platform-pages", f"redirects:{house}", f"catalog:{house}", "site-from-store", "stores"]
tags += [f"page:{r['id']}" for r in rows] + [f"page:{r['id']}" for r in plan["takeOff"]]
open(os.path.join(a.outdir, "tags.txt"), "w").write("\n".join(tags) + "\n")

if a.new_theme:
    switch = f"""do $switch$
declare
  n bigint;
begin
  -- The store as read, the new menu there, no redirect yet from an old address, and every draft as the generators build it.
  perform 1 from commerce.stores s where s.id = '{house}'::uuid and md5(s.theme::text) = '{a.theme}' and md5(coalesce(s.custom_css, '')) = '{a.css}'
    and s.header_menu_id = '{a.menu_now}'::uuid and md5(({theme_expr})::text) = '{a.new_theme}';
  if not found then raise exception 'switch: the store is not as it was read'; end if;
  perform 1 from commerce.menus m where m.id = '{plan['menu']}'::uuid and m.store_id = '{house}'::uuid;
  if not found then raise exception 'switch: the new menu is not there'; end if;
  if exists (select 1 from commerce.redirects r where r.store_id = '{house}'::uuid and r.source in ({sources})) then
    raise exception 'switch: an old address already redirects';
  end if;
  create temp table switch_want (id uuid primary key, owner uuid, type text not null, slug text not null, md5 text not null) on commit drop;
  insert into switch_want values
    {want};
  select count(*) into n from switch_want w join commerce.pages p on p.id = w.id and p.type = w.type and p.slug = w.slug
    and (p.store_id = w.owner or (p.store_id is null and w.owner is null)) and md5(p.draft::text) = w.md5;
  if n <> {len(rows)} then raise exception 'switch: % of {len(rows)} drafts are as built', n; end if;
  create temp table switch_off (id uuid primary key, slug text not null) on commit drop;
  insert into switch_off values
    {off};

  -- 1. What is live now, kept as a published version of every page touched that has no version holding it.
  insert into commerce.page_versions (store_id, page_id, kind, content, created_by, created_at)
  select p.store_id, p.id, 'published', p.published, '{ACCOUNT}'::uuid, clock_timestamp()
  from commerce.pages p
  where p.id in (select id from switch_want union all select id from switch_off) and p.published is not null
    and not exists (select 1 from commerce.page_versions v where v.page_id = p.id and md5(v.content::text) = md5(p.published::text));

  -- 2. Every page, the header and the footer published, as the editor's Publish does: the draft goes live, a published version, an entry.
  with pub as (
    update commerce.pages p set published = p.draft, published_at = now(), first_published_at = coalesce(p.first_published_at, now()),
      updated_at = now(), updated_by = '{ACCOUNT}'::uuid
    from switch_want w where p.id = w.id and md5(p.draft::text) = w.md5
    returning p.id, p.store_id, p.type, p.slug, p.draft
  ),
  kept as (
    insert into commerce.page_versions (store_id, page_id, kind, content, created_by, created_at)
    select pub.store_id, pub.id, 'published', pub.draft, '{ACCOUNT}'::uuid, clock_timestamp() from pub returning 1
  ),
  noted as (
    insert into commerce.audit_log (account_id, store_id, action, details, area, acted_by, target_type, target_id)
    select '{ACCOUNT}'::uuid, pub.store_id, case when pub.store_id is null then 'platform.' else 'store.' end || pub.type || '_published',
      jsonb_build_object('page', pub.id, 'slug', pub.slug, 'label', pub.draft->>'title', 'by', 'Claude: the site switch the owner approved'),
      case when pub.store_id is null then 'platform' else 'website' end, 'person', 'page', pub.id::text
    from pub returning 1
  )
  select (select count(*) from pub) + 0 * (select count(*) from kept) + 0 * (select count(*) from noted) into n;
  if n <> {len(rows)} then raise exception 'switch: % of {len(rows)} published', n; end if;

  -- 3. The merged pages taken off the site as Unpublish does; their drafts stay.
  with gone as (
    update commerce.pages p set published = null, published_at = null, updated_at = now(), updated_by = '{ACCOUNT}'::uuid
    from switch_off o where p.id = o.id and p.store_id = '{house}'::uuid and p.slug = o.slug and p.published_at is not null
    returning p.id, p.store_id, p.slug
  ),
  noted as (
    insert into commerce.audit_log (account_id, store_id, action, details, area, acted_by, target_type, target_id)
    select '{ACCOUNT}'::uuid, gone.store_id, 'store.page_unpublished', jsonb_build_object('page', gone.id, 'slug', gone.slug, 'by', 'Claude: the site switch the owner approved'),
      'website', 'person', 'page', gone.id::text
    from gone returning 1
  )
  select (select count(*) from gone) + 0 * (select count(*) from noted) into n;
  if n <> {len(plan['takeOff'])} then raise exception 'switch: % of {len(plan['takeOff'])} taken off', n; end if;

  -- 4. Their addresses redirected, as the redirect editor writes one.
  with made as (
    insert into commerce.redirects (store_id, kind, source, target, origin, created_by)
    select '{house}'::uuid, 'manual', r.source, r.target, 'assistant', '{ACCOUNT}'::uuid
    from (values
    {redirects}
    ) as r(source, target)
    returning id, store_id, source, target
  ),
  noted as (
    insert into commerce.audit_log (account_id, store_id, action, details, area, acted_by, target_type, target_id)
    select '{ACCOUNT}'::uuid, made.store_id, 'redirect.created', jsonb_build_object('from', made.source, 'to', made.target, 'by', 'Claude: the site switch the owner approved'),
      'website', 'person', 'redirect', made.id::text
    from made returning 1
  )
  select (select count(*) from made) + 0 * (select count(*) from noted) into n;
  if n <> {len(plan['redirects'])} then raise exception 'switch: % of {len(plan['redirects'])} redirects', n; end if;

  -- 5. The store: the ink theme (its colours and heading font; the rest kept), the site CSS (the old kept as a version first), the new menu.
  insert into commerce.css_versions (store_id, css, created_by, created_at)
  select s.id, s.custom_css, '{ACCOUNT}'::uuid, clock_timestamp() from commerce.stores s
  where s.id = '{house}'::uuid and coalesce(s.custom_css, '') <> ''
    and s.custom_css is distinct from (select v.css from commerce.css_versions v where v.store_id = s.id order by v.created_at desc, v.id desc limit 1);
  update commerce.stores s set theme = {theme_expr}, custom_css = $css${css}$css$, header_menu_id = '{plan['menu']}'::uuid
  where s.id = '{house}'::uuid and md5(s.theme::text) = '{a.theme}';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'switch: the store was not changed'; end if;
  insert into commerce.css_versions (store_id, css, created_by, created_at)
  values ('{house}'::uuid, $css${css}$css$, '{ACCOUNT}'::uuid, clock_timestamp());
  insert into commerce.audit_log (account_id, store_id, action, details, area, acted_by) values
    ('{ACCOUNT}'::uuid, '{house}'::uuid, 'store.theme_updated', jsonb_build_object('base', 'minimal', 'savedId', null, 'by', 'Claude: the ink theme, at the site switch'), 'website', 'person'),
    ('{ACCOUNT}'::uuid, '{house}'::uuid, 'store.css_saved', jsonb_build_object('length', {len(css)}, 'by', 'Claude: the ink site CSS, at the site switch'), 'website', 'person'),
    ('{ACCOUNT}'::uuid, '{house}'::uuid, 'store.navigation_updated', jsonb_build_object('headerMenuId', '{plan['menu']}', 'by', 'Claude: the new main menu, at the site switch'), 'website', 'person');
end
$switch$;
select (select count(*) from commerce.pages p where p.id in ({", ".join(f"'{r['id']}'" for r in rows)}) and md5(p.published::text) = md5(p.draft::text)) as published,
  (select count(*) from commerce.redirects r where r.store_id = '{house}'::uuid and r.source in ({sources})) as redirects,
  (select md5(theme::text) = '{a.new_theme}' and header_menu_id = '{plan['menu']}'::uuid from commerce.stores where id = '{house}'::uuid) as store_switched;"""
    open(os.path.join(a.outdir, "switch.sql"), "w").write(switch)

print(json.dumps({"rows": len(rows), "takeOff": len(plan["takeOff"]), "redirects": len(plan["redirects"]), "css": len(css), "tags": len(tags),
                  "switch": bool(a.new_theme)}))
