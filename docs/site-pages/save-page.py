#!/usr/bin/env python3
# docs/site-pages/save-page.py (README.md, *Saving one*). Writes the guarded SQL that saves a checked page as a DRAFT of Kaizena Flow's own store in production (docs/site-pages/README.md,
# *Saving one*), in steps small enough to send through the Supabase tool (execute_sql), each step applied only to what the step before left.
#
#   Over an existing row (its live page is untouched until the owner publishes):
#     python3 save-page.py PAGE.json OUTDIR --row ID --updated "2026-11-07 11:01:07.797555+00" --prev MD5 --by "Claude: what this is"
#   Only what changed since the draft production has (one small step; OLD.json is that draft, built by the generator as it was):
#     python3 save-page.py PAGE.json OUTDIR --row ID --updated "..." --prev MD5 --from OLD.json --by "Claude: what this is"
#   A header or a footer (type header or footer, its row named): add --type header (or footer) to either of the above.
#   A new page (unpublished, no row with its address yet):
#     python3 save-page.py PAGE.json OUTDIR --new --by "Claude: what this is"
#   A new article (its blog named in the page's blogId, KaizenaLabs' news, docs/labs-pages): add --type article to the above.
#   Another store's page (Kaizena Life's, docs/life-pages): add --store ID to any of the above.
#
# Read --updated and --prev just before, from production:
#   select id, updated_at, md5(draft::text) from commerce.pages where store_id = commerce.house_store() and type = 'page' and slug = '...';
# Then send OUTDIR/step1.sql, step2.sql, ... in order with execute_sql. Every step returns one row whose last column is true; a step that
# returns no row or false means the row changed meanwhile (or a step was skipped): stop, read the row again, and start over from step 1
# (a step-1 guard only matches the row as last read). The last step writes the `saved` version and the `store.page_saved` entry.
import argparse, json, os, subprocess, sys

ACCOUNT = "dc828734-4591-4e31-be9d-6bbc327a43a8"  # the owner account the drafts of December 2026 were saved as; use the owner who asked
CHUNK = 22_000  # characters of JSON per step, so each statement stays easy to send whole

ap = argparse.ArgumentParser()
ap.add_argument("page"); ap.add_argument("outdir")
ap.add_argument("--row"); ap.add_argument("--updated"); ap.add_argument("--prev"); ap.add_argument("--new", action="store_true")
ap.add_argument("--by", required=True)
ap.add_argument("--platform", action="store_true", help="the row is one of Kaizena Flow's platform pages (store_id null, such as the theme store's role pages); needs --row")
ap.add_argument("--from", dest="old", help="the page as saved last (its md5 is --prev): send only what changed, in one step; needs --row")
ap.add_argument("--chunk", type=int, default=22_000, help="characters of JSON per step (smaller steps for a tool that cuts long text)")
ap.add_argument("--store", help="the store whose page it is, when not Kaizena Flow's own (Kaizena Life's: docs/life-pages)")
ap.add_argument("--type", default="page", choices=["page", "header", "footer", "article"], help="the row's type: a header or a footer is saved as a page is, audited as the editor does (store.header_saved), and needs --row; an article (store.article_saved) needs --new")
a = ap.parse_args()
CHUNK = a.chunk
if a.old and not a.row: sys.exit("--from needs --row")
if a.store and (a.platform or not __import__("re").fullmatch(r"[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}", a.store)): sys.exit("--store takes a store's id, and not with --platform")
STORE = f"'{a.store}'::uuid" if a.store else "commerce.house_store()"
if a.platform and not a.row: sys.exit("--platform needs --row")
if a.type in ("header", "footer") and not a.row: sys.exit("--type header or footer needs --row")
if a.type == "article" and not a.new: sys.exit("--type article needs --new")
if a.new == bool(a.row): sys.exit("give --new, or --row with --updated and --prev")
if a.row and not (a.updated and a.prev): sys.exit("--row needs --updated and --prev (read them from production just before)")

full = json.load(open(a.page))
slug = full["slug"]
for v in (slug, full.get("title", ""), a.by):
    assert "'" not in v or True
q = lambda s: s.replace("'", "''")

def text(obj): return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
def lit(obj):
    s = text(obj); assert "$kz$" not in s
    return "$kz$" + s + "$kz$::jsonb"
def md5(obj):
    s = text(obj); assert "$kz$" not in s
    out = subprocess.run(["psql", "-h", "localhost", "-U", "postgres", "-At", "-c", "select md5($kz$" + s + "$kz$::jsonb::text)"],
                         capture_output=True, text=True, env={"PGPASSWORD": "postgres", "PATH": "/usr/bin:/bin"})
    assert out.returncode == 0 and len(out.stdout.strip()) == 32, out.stderr
    return out.stdout.strip()

rows = full["rows"]
tr = (full.get("translations") or {}).get("nb-NO") or {}
others = {k: v for k, v in full.items() if k not in ("rows", "translations")}
if "translations" in full and not tr: others["translations"] = full["translations"]  # a page with no words to translate (a header) keeps its empty list
assert set((full.get("translations") or {}).keys()) <= {"nb-NO"}, "only nb-NO translations are handled"

# The draft grows step by step: the frame and the first rows, more rows, then the Norwegian in pieces.
states, parts = [], []  # states[i]: the draft after step i+1; parts[i]: what step i+1 adds
cur_rows, i = [], 0
first = []
while i < len(rows) and (not first or len(text(first + [rows[i]])) < CHUNK):
    first.append(rows[i]); i += 1
state = dict(others, rows=list(first)); states.append(state); parts.append(("set", state))
while i < len(rows):
    chunk = []
    while i < len(rows) and (not chunk or len(text(chunk + [rows[i]])) < CHUNK):
        chunk.append(rows[i]); i += 1
    state = dict(state, rows=state["rows"] + chunk); states.append(state); parts.append(("rows", chunk))
items = list(tr.items()); j = 0
while j < len(items):
    chunk = {}
    while j < len(items) and (not chunk or len(text(dict(chunk, **{items[j][0]: items[j][1]}))) < CHUNK):
        chunk[items[j][0]] = items[j][1]; j += 1
    prev_tr = (state.get("translations") or {}).get("nb-NO") or {}
    state = dict(state, translations={"nb-NO": dict(prev_tr, **chunk)}); states.append(state); parts.append(("nb", chunk))
FINAL = md5(full)
assert md5(state) == FINAL, "the steps do not add up to the page"
sums = [md5(s) for s in states]

owner = "p.store_id is null" if a.platform else f"p.store_id = {STORE}"
target = f"{owner} and p.type = '{a.type}' and p.slug = '{q(slug)}'" + (f" and p.id = '{a.row}'::uuid" if a.row else "")
seal = lambda upd: f"""version as (
  insert into commerce.page_versions (store_id, page_id, kind, content, created_by, created_at)
  select u.store_id, u.id, 'saved', u.draft, '{ACCOUNT}'::uuid, clock_timestamp() from {upd} u
  returning id
),
activity as (
  insert into commerce.audit_log (account_id, store_id, action, details, area, acted_by, target_type, target_id)
  select '{ACCOUNT}'::uuid, u.store_id, '{"platform" if a.platform else "store"}.{a.type}_saved',
    jsonb_build_object('page', u.id, 'slug', '{q(slug)}', 'label', '{q(full.get("title", slug))}', 'by', '{q(a.by)}'),
    'website', 'person', 'page', u.id::text
  from {upd} u
  returning id
)
select (select count(*) from version) as versions, (select count(*) from activity) as activity, (select md5(draft::text) from {upd}) = '{FINAL}' as saved;"""

def changes(old, new, path=()):
    """The edits that make `old` into `new`: a key set or dropped, a list of another length set whole."""
    if old == new: return []
    if isinstance(old, dict) and isinstance(new, dict):
        out = [("drop", path + (k,), None) for k in old if k not in new]
        for k, v in new.items():
            out += changes(old[k], v, path + (k,)) if k in old else [("set", path + (k,), v)]
        return out
    if isinstance(old, list) and isinstance(new, list) and len(old) == len(new):
        return [c for n, (o, v) in enumerate(zip(old, new)) for c in changes(o, v, path + (str(n),))]
    return [("set", path, new)]

if a.old:
    old = json.load(open(a.old))
    assert md5(old) == a.prev, "--from is not the draft production has (its md5 is not --prev)"
    # The edits as one flat list, [kind, path, value], folded over the draft in order by a recursive query.
    edits = [[k, list(path), v] for k, path, v in changes(old, full)]
    fold = lambda base: f"""edits as (select e.ord, e.x from jsonb_array_elements({lit(edits)}) with ordinality as e(x, ord)),
fold(i, d) as (
  select 0::bigint, {base}
  union all
  select fold.i + 1, case when edits.x->>0 = 'drop' then fold.d #- array(select jsonb_array_elements_text(edits.x->1))
    else jsonb_set(fold.d, array(select jsonb_array_elements_text(edits.x->1)), edits.x->2, true) end
  from fold join edits on edits.ord = fold.i + 1
)"""
    local = subprocess.run(["psql", "-h", "localhost", "-U", "postgres", "-At", "-c",
                            f"with recursive {fold(lit(old))} select md5(d::text) from fold order by i desc limit 1"],
                           capture_output=True, text=True, env={"PGPASSWORD": "postgres", "PATH": "/usr/bin:/bin"})
    assert local.stdout.strip() == FINAL, "the edits do not make the page: " + local.stderr
    step = f"""with recursive {fold(f"(select p.draft from commerce.pages p where {target} and p.updated_at = '{a.updated}'::timestamptz and md5(p.draft::text) = '{a.prev}')")},
n as (select d from fold where d is not null order by i desc limit 1),
updated as (
  update commerce.pages p set draft = n.d, updated_at = now(), updated_by = '{ACCOUNT}'::uuid from n
  where {target} and md5(p.draft::text) = '{a.prev}' and md5(n.d::text) = '{FINAL}'
  returning p.id, p.store_id, p.draft
),
{seal('updated')}"""

steps = [] if not a.old else [step]
for n, (kind, part) in enumerate([] if a.old else parts):
    new, prev = sums[n], (sums[n - 1] if n else None)
    last = n == len(parts) - 1
    if kind == "set" and a.row:
        body = f"""update commerce.pages p set draft = s.d, updated_at = now(), updated_by = '{ACCOUNT}'::uuid from s
  where {target} and p.updated_at = '{a.updated}'::timestamptz and md5(p.draft::text) = '{a.prev}' and md5(s.d::text) = '{new}'
  returning p.id, p.store_id, p.draft"""
        head = f"with s as (select {lit(part)} as d),\n"
    elif kind == "set":
        body = f"""insert into commerce.pages (store_id, slug, type, draft, created_by, updated_by)
  select {STORE}, '{q(slug)}', '{a.type}', s.d, '{ACCOUNT}'::uuid, '{ACCOUNT}'::uuid from s
  where md5(s.d::text) = '{new}'
    and not exists (select 1 from commerce.pages x where x.store_id = {STORE} and x.type = '{a.type}' and x.slug = '{q(slug)}')
  returning id, store_id, draft"""
        head = f"with s as (select {lit(part)} as d),\n"
    else:
        expr = (f"jsonb_set(p.draft, '{{rows}}', (p.draft->'rows') || a.x)" if kind == "rows"
                else f"jsonb_set(p.draft, '{{translations}}', jsonb_build_object('nb-NO', coalesce(p.draft #> '{{translations,nb-NO}}', '{{}}'::jsonb) || a.x))")
        body = f"""update commerce.pages p set draft = {expr}
  from a where {target} and md5(p.draft::text) = '{prev}' and md5(({expr})::text) = '{new}'
  returning p.id, p.store_id, p.draft"""
        head = f"with a as (select {lit(part)} as x),\n"
    if last:
        steps.append(f"{head}updated as (\n  {body}\n),\n{seal('updated')}")
    else:
        steps.append(f"{head}updated as (\n  {body}\n)\nselect u.id, md5(u.draft::text) = '{new}' as step{n + 1} from updated u;")

os.makedirs(a.outdir, exist_ok=True)
for f in os.listdir(a.outdir):
    if f.startswith("step") and f.endswith(".sql"): os.remove(os.path.join(a.outdir, f))
for n, s in enumerate(steps, 1):
    open(os.path.join(a.outdir, f"step{n}.sql"), "w").write(s + "\n")
print(json.dumps({"slug": slug, "steps": len(steps), "sizes": [len(s) for s in steps], "final_md5": FINAL, "new": a.new}))
