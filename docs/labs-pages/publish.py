#!/usr/bin/env python3
# docs/labs-pages/publish.py (site-map.md, *Publishing*). Writes the one statement that puts KaizenaLabs' pages live, as Kaizena Life's switch
# did (docs/life-pages/switch.py), from the files the generators write and the store as read from production just before:
#
#   pnpm exec vitest run --config docs/labs-pages/vitest.config.mts     # the pages, the chrome, the menus, the theme, the CSS and the form
#   python3 docs/labs-pages/publish.py PLAN.json OUTDIR
#
# The drafts are saved first, each with save-page.py (README in docs/site-pages); this statement then checks every draft is as built, the
# store and its menus as read, keeps what is live as a published version, publishes the pages, the header and the footer as the editor's
# Publish does, writes the two menus over (their ids kept), and gives the store the theme (when it changes) and the site CSS (the old CSS kept
# as a version), each with the entry the admin writes. Phase 2's parts, each only when the plan names it: the company details (`details`),
# search engines let in (`seo`), new forms (`forms`), the blog's name (`blog`) and pages given a place (`roles`), each guarded by what was
# read and entered in the change log as the admin's own save would. Phase 2b's (the site in Norwegian): forms already made, changed in place
# (`formChanges`, as the form editor saves one); the site CSS is left alone when it is as built. One DO block: all of it or none of it. OUTDIR/tags.txt lists the cache
# tags to refresh, at most 16 a line (one call each).
import argparse, hashlib, json, os, re, subprocess

ACCOUNT = "dc828734-4591-4e31-be9d-6bbc327a43a8"  # the owner account the drafts of December 2026 were saved as
OUT = "/tmp/kaizena-site-pages"
UUID = re.compile(r"[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}")

ap = argparse.ArgumentParser()
ap.add_argument("plan"); ap.add_argument("outdir")
a = ap.parse_args()
plan = json.load(open(a.plan))
BY = plan.get("by", "Claude: KaizenaLabs by daylight, phase 1 the owner asked to see live")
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
def entry(action, details, target=None):
    """A change-log entry as the admin writes it: its area from the database's own table (`commerce.audit_area_of()`)."""
    t = f", '{target[0]}', '{target[1]}'" if target else ", null, null"
    return (f"  insert into commerce.audit_log (account_id, store_id, action, details, area, acted_by, target_type, target_id)\n"
            f"  values ('{ACCOUNT}'::uuid, {S}, '{action}', {details}, commerce.audit_area_of('{action}'), 'person'{t});\n")

S = uid(plan["store"])
pages = [dict(p, md5=md5_of(json.load(open(os.path.join(OUT, p["file"]))))) for p in plan["publish"]]
menus = [dict(m, menu=json.load(open(os.path.join(OUT, m["file"])))) for m in plan["menus"]]
theme = json.load(open(os.path.join(OUT, plan["theme"]["file"])))
theme_changes = md5_of(theme) != plan["theme"]["now"]
css = open(os.path.join(OUT, plan["css"]["file"])).read().strip()
assert "$css$" not in css and "<" not in css
details, seo, blog = plan.get("details"), plan.get("seo"), plan.get("blog")
forms = [json.load(open(os.path.join(OUT, f["file"]))) for f in plan.get("forms", [])]
# Forms already made, changed in place (their questions and words, as the form editor's save of one): each with the md5 of
# `jsonb_build_object('questions', questions, 'words', words)` as read.
changed_forms = [dict(f, form=json.load(open(os.path.join(OUT, f["file"])))) for f in plan.get("formChanges", [])]
css_changes = hashlib.md5(css.encode()).hexdigest() != plan["css"]["now"]
roles = plan.get("roles", [])

want = ",\n    ".join(f"({uid(p['id'])}, '{p['type']}', '{q(p['slug'])}', '{p['md5']}')" for p in pages)
menu_guard = " and ".join(f"exists (select 1 from commerce.menus m where m.id = {uid(m['id'])} and m.store_id = {S} and md5(m.items::text) = '{m['md5']}')" for m in menus)
DETAILS = "md5(concat_ws('|', s.legal_name, s.organisation_number, s.contact_email, s.postal_address, s.country))"
store_guard = (f"exists (select 1 from commerce.stores s where s.id = {S} and md5(s.theme::text) = '{plan['theme']['now']}' "
               f"and md5(coalesce(s.custom_css, '')) = '{plan['css']['now']}' and s.header_id = {uid(plan['headerId'])} and s.footer_id = {uid(plan['footerId'])}"
               + (f" and {DETAILS} = '{details['now']}'" if details else "")
               + (f" and md5(s.seo::text) = '{seo['now']}'" if seo else "")
               + ")")
extra_guard = "".join(
    [f" and exists (select 1 from commerce.blogs b where b.id = {uid(blog['id'])} and b.store_id = {S} and md5(b.titles::text) = '{blog['now']}')"] if blog else []
) + "".join(f" and not exists (select 1 from commerce.forms f where f.id = {uid(f['id'])})" for f in forms) + "".join(
    f" and exists (select 1 from commerce.forms f where f.id = {uid(c['form']['id'])} and f.store_id = {S} and md5(jsonb_build_object('questions', f.questions, 'words', f.words)::text) = '{c['now']}')"
    for c in changed_forms)

check = f"""with want(id, type, slug, md5) as (values
    {want}
)
select
  (select count(*) from want w join commerce.pages p on p.id = w.id and p.store_id = {S} and p.type = w.type and p.slug = w.slug and md5(p.draft::text) = w.md5) = {len(pages)} as drafts_as_built,
  (select json_agg(w.slug) from want w where not exists (select 1 from commerce.pages p where p.id = w.id and md5(p.draft::text) = w.md5)) as drafts_not_yet,
  {store_guard} as store_as_read,
  {menu_guard} as menus_as_read,
  true{extra_guard} as rest_as_read;"""
open(os.path.join(a.outdir, "check.sql"), "w").write(check + "\n")

# Everything written from text is held in a variable whose md5 is checked first, so a slip in copying stops it before it changes anything.
literals = [(f"menu_{n}", "jsonb", lit(m["menu"]["items"]), md5_of(m["menu"]["items"])) for n, m in enumerate(menus)]
literals += [("new_theme", "jsonb", lit(theme), md5_of(theme)), ("new_css", "text", f"$css${css}$css$", hashlib.md5(css.encode()).hexdigest())]
literals += [(f"form_{n}", "jsonb", lit(f), md5_of(f)) for n, f in enumerate(forms)]
literals += [(f"changed_form_{n}", "jsonb", lit(c["form"]), md5_of(c["form"])) for n, c in enumerate(changed_forms)]
if details: literals.append(("new_details", "jsonb", lit(details["new"]), md5_of(details["new"])))
declared = "".join(f"  {name} {kind} := {value};\n" for name, kind, value, _ in literals)
checked = "".join(f"  if md5({name}::text) <> '{digest}' then raise exception 'publish: {name} is not as built'; end if;\n" for name, _, _, digest in literals)

# 5. Phase 2's parts (and phase 2b's: forms changed in place).
rest = ""
if details:
    # The company details as the admin's Company page saves them (`saveStoreDetails`), the keys that changed named in its entry.
    rest += f"""  update commerce.stores s set legal_name = new_details->>'legalName', organisation_number = new_details->>'organisationNumber',
    contact_email = new_details->>'contactEmail', postal_address = new_details->>'postalAddress', country = new_details->>'country'
  where s.id = {S} and {DETAILS} = '{details['now']}';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'publish: the company details were not written'; end if;
""" + entry("store.details_updated", f"jsonb_build_object('changed', {lit(details['changed'])}, 'by', '{q(BY)}')")
if seo:
    # Search engines let in (`saveStoreSeo`): the rest of the store's search settings kept.
    rest += f"""  update commerce.stores s set seo = jsonb_set(s.seo, '{{hidden}}', '{text(seo['hidden'])}'::jsonb) where s.id = {S} and md5(s.seo::text) = '{seo['now']}';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'publish: the search settings were not written'; end if;
""" + entry("store.seo_updated", f"jsonb_build_object('hidden', {text(seo['hidden'])}, 'by', '{q(BY)}')")
for n, f in enumerate(forms):
    # A new form as the form editor makes one (`saveForm`): its id chosen by the generator, so the page that places it names it.
    rest += f"""  insert into commerce.forms (id, store_id, kind, name, questions, words, delivery, signup, keep_months, created_by, updated_by)
  values ({uid(f['id'])}, {S}, form_{n}->>'kind', form_{n}->>'name', form_{n}->'questions', form_{n}->'words', form_{n}->'delivery', null,
    (form_{n}->>'keepMonths')::int, '{ACCOUNT}'::uuid, '{ACCOUNT}'::uuid);
""" + entry("store.form_made", f"jsonb_build_object('kind', form_{n}->>'kind', 'questions', jsonb_array_length(form_{n}->'questions'), 'recipients', "
                               f"jsonb_array_length(form_{n}->'delivery'->'recipients'), 'keepMonths', (form_{n}->>'keepMonths')::int, 'payment', false, 'by', '{q(BY)}')",
                               ("form", f["id"]))
for n, c in enumerate(changed_forms):
    # A form changed as the form editor saves one (`saveForm` with its id): its questions and words, its kind, address and the rest kept.
    rest += f"""  update commerce.forms f set questions = changed_form_{n}->'questions', words = changed_form_{n}->'words', updated_at = now(), updated_by = '{ACCOUNT}'::uuid
  where f.id = {uid(c['form']['id'])} and f.store_id = {S} and f.kind = changed_form_{n}->>'kind' and md5(jsonb_build_object('questions', f.questions, 'words', f.words)::text) = '{c['now']}';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'publish: the form {c['form']['id']} was not changed'; end if;
""" + entry("store.form_changed", f"jsonb_build_object('kind', changed_form_{n}->>'kind', 'questions', jsonb_array_length(changed_form_{n}->'questions'), 'recipients', "
                                  f"(select jsonb_array_length(delivery->'recipients') from commerce.forms where id = {uid(c['form']['id'])}), 'keepMonths', "
                                  f"(select keep_months from commerce.forms where id = {uid(c['form']['id'])}), 'payment', false, 'by', '{q(BY)}')",
                                  ("form", c["form"]["id"]))
if blog:
    # The blog's name per language (`saveBlog`), its address and comments kept.
    rest += f"""  update commerce.blogs b set titles = {lit(blog['titles'])}, updated_at = now() where b.id = {uid(blog['id'])} and b.store_id = {S} and md5(b.titles::text) = '{blog['now']}';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'publish: the blog was not named'; end if;
""" + entry("store.article_blog_saved", f"jsonb_build_object('blog', '{blog['id']}', 'handle', 'blog', 'comments', (select comments from commerce.blogs where id = {uid(blog['id'])}), 'created', false, 'by', '{q(BY)}')",
            ("blog", blog["id"]))
for r in roles:
    # A page given its place (`setPageRole`): published above, so it may hold one.
    page = next(p for p in pages if p["slug"] == r["slug"] and p["type"] == "page")
    rest += f"""  insert into commerce.page_roles (store_id, role, page_id) values ({S}, '{r['role']}', {uid(page['id'])})
    on conflict (store_id, role) do update set page_id = excluded.page_id, updated_at = now();
""" + entry("store.page_role_changed", f"jsonb_build_object('role', '{r['role']}', 'page', '{page['id']}', 'by', '{q(BY)}')")

theme_sql = (f"""  update commerce.stores s set theme = new_theme where s.id = {S} and md5(s.theme::text) = '{plan['theme']['now']}';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'publish: the theme was not changed'; end if;
  insert into commerce.audit_log (account_id, store_id, action, details, area, acted_by) values
    ('{ACCOUNT}'::uuid, {S}, 'store.theme_updated', jsonb_build_object('base', {lit(theme.get('base'))}, 'savedId', null, 'by', '{q(BY)}'), 'website', 'person');
""" if theme_changes else "  -- The theme is as built already: left as it is.\n")

css_sql = (f"""  insert into commerce.css_versions (store_id, css, created_by, created_at)
  select s.id, s.custom_css, '{ACCOUNT}'::uuid, clock_timestamp() from commerce.stores s
  where s.id = {S} and coalesce(s.custom_css, '') <> ''
    and s.custom_css is distinct from (select v.css from commerce.css_versions v where v.store_id = s.id order by v.created_at desc, v.id desc limit 1);
  update commerce.stores s set custom_css = new_css where s.id = {S} and md5(coalesce(s.custom_css, '')) = '{plan['css']['now']}';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'publish: the site CSS was not changed'; end if;
  insert into commerce.css_versions (store_id, css, created_by, created_at)
  values ({S}, new_css, '{ACCOUNT}'::uuid, clock_timestamp());
  insert into commerce.audit_log (account_id, store_id, action, details, area, acted_by) values
    ('{ACCOUNT}'::uuid, {S}, 'store.css_saved', jsonb_build_object('length', {len(css)}, 'by', '{q(BY)}'), 'website', 'person');
""" if css_changes else "  -- The site CSS is as built already: left as it is.\n")

publish = f"""do $publish$
declare
  n bigint;
{declared}begin
{checked}  -- The store, its menus and the rest as read, and every draft as the generators build it.
  perform 1 where {store_guard} and {menu_guard}{extra_guard};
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

  -- 4. The store: the theme and the site CSS, each when it changes, the old CSS kept as a version first.
{theme_sql}{css_sql}{("" if not rest else chr(10) + "  -- 5. What else the plan names: the company details, search engines, forms (new or changed), the blog's name, the pages' places." + chr(10) + rest)}end
$publish$;
select (select count(*) from commerce.pages p where p.store_id = {S} and p.id in ({", ".join(f"'{p['id']}'" for p in pages)}) and md5(p.published::text) = md5(p.draft::text)) as published,
  (select md5(theme::text) = '{md5_of(theme)}' and md5(custom_css) = '{hashlib.md5(css.encode()).hexdigest()}' from commerce.stores where id = {S}) as store_as_built,
  (select count(*) from commerce.menus m where m.store_id = {S} and m.id in ({", ".join(f"'{m['id']}'" for m in menus)}) and m.updated_by = '{ACCOUNT}'::uuid) as menus,
  (select json_build_object('legal', legal_name, 'org', organisation_number, 'hidden', seo->'hidden') from commerce.stores where id = {S}) as store,
  (select count(*) from commerce.forms f where f.store_id = {S}) as forms,
  (select json_agg(r.role) from commerce.page_roles r where r.store_id = {S}) as roles;"""
open(os.path.join(a.outdir, "publish.sql"), "w").write(publish + "\n")

tags = [f"store:{plan['slug']}", f"store-id:{plan['store']}", f"pages:{plan['store']}", f"menus:{plan['store']}", "site-from-store", "stores"]
tags += [f"forms:{plan['store']}"] if forms or changed_forms else []
tags += [f"page:{p['id']}" for p in pages]
lines = [tags[i:i + 16] for i in range(0, len(tags), 16)]
open(os.path.join(a.outdir, "tags.txt"), "w").write("\n".join(" ".join(line) for line in lines) + "\n")
print(json.dumps({"pages": len(pages), "menus": len(menus), "theme": theme_changes, "css": len(css), "forms": len(forms), "changed_forms": len(changed_forms), "css_changes": css_changes, "check": len(check), "publish": len(publish), "tags": len(tags)}))
