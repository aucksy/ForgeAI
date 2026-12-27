"""Tests for scripts/ci/system_map.py, the system map's gap list (OpenSpec change keep-system-map-current).

Run: python3 -m unittest discover -s scripts/ci -p 'test_system_map.py'   (seconds; the build check runs it on every
push, and the System map job runs it before every rebuild). Sample files only, no network. Two tests make a tiny git
repo in a temp folder. Test names follow the scenarios in the change's spec.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import system_map as sm  # noqa: E402

WELCOME = "apps/mobile/src/onboarding/WelcomeScreen.tsx"
GYM_FIRST = "apps/mobile/src/onboarding/gymFirst.ts"
WA_CHECK = "apps/mobile/src/onboarding/waCheckPhase.ts"
ROOT_LAYOUT = "apps/mobile/src/app/_layout.tsx"


def feature(fid, *entry, name=None, status="live", sources=()):
    return {"kind": "feature", "id": fid, "name": name or ("Feature " + fid), "entry": list(entry),
            "status": status, "sources": list(sources)}


def gaps_of(tree, features, renames=None):
    return sm.build(list(tree), tree.get, features, renames)


class HisCase(unittest.TestCase):
    """The main session's example (16 Dec 2026): the December sign-up files were missing from the map."""

    def setUp(self):
        self.tree = {
            WELCOME: "import { pickGym } from './gymFirst';\nexport default function W() { return pickGym(); }\n",
            GYM_FIRST: "import { phase } from './waCheckPhase';\nexport const pickGym = () => phase;\n",
            WA_CHECK: "export const phase = 'verify';\n",
            # a root layout that imports ten files, one of them the sign-up step
            ROOT_LAYOUT: "import g from '../onboarding/gymFirst';\n"
                         + "".join(f"import l{i} from '../lib/l{i}';\n" for i in range(9)),
        }
        self.tree.update({f"apps/mobile/src/lib/l{i}.ts": "" for i in range(9)})
        self.features = [feature("F-phone-100", WELCOME + ":12", name="Welcome: pick your gym first"),
                         feature("F-phone-115", WELCOME), feature("F-shell", ROOT_LAYOUT, name="App shell")]

    def test_his_case_the_december_signup_files_are_listed_with_their_likely_features(self):
        g = gaps_of(self.tree, self.features)
        first, wa = g["files"][GYM_FIRST], g["files"][WA_CHECK]
        self.assertEqual((first["status"], first["how"], first["hops"]), ("linked", "uses", 1))
        # the welcome screen's own features rank above the root layout's
        self.assertEqual(first["features"], ["F-phone-100", "F-phone-115", "F-shell"])
        self.assertEqual(first["via"], [WELCOME, ROOT_LAYOUT])
        self.assertEqual((wa["status"], wa["hops"], wa["via"]), ("linked", 2, [WELCOME, ROOT_LAYOUT]))
        self.assertEqual(wa["features"], ["F-phone-100", "F-phone-115", "F-shell"])
        md = sm.to_markdown(g, self.features)
        self.assertIn(f"`{GYM_FIRST}`: F-phone-100 Welcome: pick your gym first; F-phone-115", md)
        self.assertIn(f"Used by `{WELCOME}`, `{ROOT_LAYOUT}` (1 step away)", md)
        self.assertIn("(2 steps away)", md)

    def test_before_the_map_knows_the_screen_both_need_a_person(self):
        g = gaps_of(self.tree, [feature("F-other", "apps/mobile/src/other.ts")])
        self.assertEqual(g["files"][GYM_FIRST]["status"], "needs-person")
        self.assertIn("not in the map either", g["files"][GYM_FIRST]["why"])
        self.assertEqual(g["files"][WELCOME]["why"], "no app code imports it")


class WhatIsListed(unittest.TestCase):
    def test_a_file_the_map_knows_is_never_listed(self):
        tree = {"apps/mobile/src/a.ts": "x", "apps/dashboard/src/b.tsx": "y", "apps/hq/public/c.js": "z"}
        g = gaps_of(tree, [feature("F-1", "apps/mobile/src/a.ts:40-52"), feature("F-2", "apps/dashboard/src/b.tsx"),
                           feature("F-3", "apps/hq/public/c.js:7", status=sm.NOT_A_FEATURE)])
        self.assertEqual(g["files"], {})
        self.assertEqual((g["counts"]["in_map"], g["counts"]["app_files"]), (3, 3))

    def test_tests_build_output_and_installed_packages_are_never_listed(self):
        tree = {
            "apps/mobile/test/onboarding/gymFirst.test.ts": "import { x } from '../../src/lonely';",
            "apps/mobile/src/__tests__/a.ts": "import { x } from '../lonely';",
            "apps/mobile/src/thing.spec.tsx": "import { x } from './lonely';",
            "apps/dashboard/e2e/flow.ts": "",
            "apps/mobile/node_modules/pkg/index.js": "",
            "apps/dashboard/dist/assets/app.js": "",
            "apps/mobile/android/wear/src/test/java/WatchTest.kt": "",
            "apps/mobile/android/app/build/generated/R.java": "",
            "apps/mobile/src/lonely.ts": "export const x = 1;",
        }
        g = gaps_of(tree, [])
        self.assertEqual(list(g["files"]), ["apps/mobile/src/lonely.ts"])
        # a test that imports a file is not a user of it
        self.assertEqual(g["files"]["apps/mobile/src/lonely.ts"]["why"], "no app code imports it")

    def test_files_outside_app_code_are_not_counted(self):
        tree = {"docs/x.ts": "", "apps/mobile/scripts/tool.mjs": "", "scripts/ci/land.py": "",
                "apps/mobile/src/data.json": "", "supabase/tests/0015_qr.sql": "", "apps/mobile/app.json": ""}
        self.assertEqual(gaps_of(tree, [])["counts"]["app_files"], 0)

    def test_every_app_area_is_counted(self):
        tree = {"packages/theme/src/palette.ts": "", "supabase/functions/phone-account/index.ts": "",
                "apps/mobile/index.js": "", "apps/mobile/plugins/withWear.js": "",
                "deploy/panel/wrangler.jsonc": "{}", ".github/actions/setup/action.yml": "",
                "apps/mobile/android/wear/src/main/java/app/Tile.kt": "", "deploy/gate/worker.js": "",
                "deploy/mail/worker.js": ""}
        areas = {p: r["area"] for p, r in gaps_of(tree, [])["files"].items()}
        self.assertEqual(areas, {
            "packages/theme/src/palette.ts": "Shared code",
            "supabase/functions/phone-account/index.ts": "Server functions (Supabase)",
            "apps/mobile/index.js": "Member app",
            "apps/mobile/plugins/withWear.js": "Member app build plugins",
            "deploy/panel/wrangler.jsonc": "Panel server",
            ".github/actions/setup/action.yml": "Build and test robots",
            "apps/mobile/android/wear/src/main/java/app/Tile.kt": "Watch app (Wear OS)",
            "deploy/gate/worker.js": "Gate server",
            "deploy/mail/worker.js": "Mail server"})

    def test_a_file_nothing_uses_needs_a_person_with_the_reason_for_its_kind(self):
        tree = {"apps/mobile/android/wear/src/main/java/app/Tile.kt": "", ".github/workflows/new.yml": "",
                "apps/mobile/plugins/withWear.js": "", "apps/mobile/src/app/(tabs)/_layout.tsx": "",
                "apps/mobile/src/app/settings/privacy.tsx": "", "supabase/functions/lonely/index.ts": "",
                "deploy/hq/wrangler.jsonc": "{}", "apps/dashboard/src/orphan.ts": ""}
        why = {p: r["why"] for p, r in gaps_of(tree, [])["files"].items()}
        self.assertEqual(why, {
            "apps/mobile/android/wear/src/main/java/app/Tile.kt":
                "Kotlin, Java or Swift file: no import links are followed",
            ".github/workflows/new.yml": "build or test robot: a script cannot tell its features",
            "apps/mobile/plugins/withWear.js": "build plugin named in app.json: a script cannot tell its features",
            "apps/mobile/src/app/(tabs)/_layout.tsx": "router layout file: a script cannot tell its features",
            "apps/mobile/src/app/settings/privacy.tsx": "router screen: no app code opens its path",
            "supabase/functions/lonely/index.ts": "server function: no app code calls it by name",
            "deploy/hq/wrangler.jsonc": "Worker settings: a script cannot tell their features",
            "apps/dashboard/src/orphan.ts": "no app code imports it"})


class Links(unittest.TestCase):
    def test_a_file_named_only_in_a_features_sources_is_linked_to_that_feature(self):
        tree = {"apps/mobile/src/helper.ts": "", "apps/mobile/src/Screen.tsx": "import h from './helper';"}
        g = gaps_of(tree, [feature("F-src", "apps/mobile/src/other.ts", sources=["file#apps/mobile/src/helper.ts"]),
                           feature("F-screen", "apps/mobile/src/Screen.tsx")])
        r = g["files"]["apps/mobile/src/helper.ts"]
        self.assertEqual((r["status"], r["how"], r["features"]), ("linked", "sources", ["F-src"]))
        self.assertIn("Named in their sources", sm.to_markdown(g, []))

    def test_a_row_marked_not_a_feature_is_never_offered_as_a_link(self):
        tree = {"apps/mobile/src/new.ts": "", "apps/mobile/src/glue.ts": "import n from './new';",
                "apps/mobile/src/Screen.tsx": "import g from './glue';"}
        g = gaps_of(tree, [feature("F-nf", "apps/mobile/src/glue.ts", status=sm.NOT_A_FEATURE,
                                   sources=["file#apps/mobile/src/new.ts"]),
                           feature("F-screen", "apps/mobile/src/Screen.tsx")])
        r = g["files"]["apps/mobile/src/new.ts"]
        self.assertEqual((r["how"], r["features"], r["hops"]), ("uses", ["F-screen"], 2))
        self.assertNotIn("apps/mobile/src/glue.ts", g["files"])  # still in the map

    def test_a_file_whose_users_are_unknown_too_needs_a_person(self):
        chain = [f"apps/mobile/src/c{i}.ts" for i in range(6)]
        tree = {p: "" for p in chain}
        for i in range(1, 6):  # c5 imports c4 ... c1 imports c0
            tree[chain[i]] = f"import x from './c{i - 1}';"
        g = gaps_of(tree, [feature("F-far", chain[5])])
        self.assertEqual(g["files"][chain[0]]["status"], "needs-person")
        self.assertEqual(g["files"][chain[0]]["why"], "the files that use it are not in the map either (4 steps checked)")
        self.assertEqual((g["files"][chain[1]]["status"], g["files"][chain[1]]["hops"]), ("linked", 4))

    def test_only_the_nearest_known_users_give_features(self):
        tree = {"apps/mobile/src/new.ts": "", "apps/mobile/src/Near.tsx": "import a from './new';",
                "apps/mobile/src/mid.ts": "import a from './new';", "apps/mobile/src/Far.tsx": "import m from './mid';"}
        g = gaps_of(tree, [feature("F-near", "apps/mobile/src/Near.tsx"), feature("F-far", "apps/mobile/src/Far.tsx")])
        self.assertEqual(g["files"]["apps/mobile/src/new.ts"]["features"], ["F-near"])

    def test_files_that_use_each_other_in_a_loop_are_handled(self):
        tree = {"apps/mobile/src/a.ts": "import b from './b';", "apps/mobile/src/b.ts": "import a from './a';"}
        g = gaps_of(tree, [])
        self.assertEqual({r["status"] for r in g["files"].values()}, {"needs-person"})
        self.assertIn("not in the map either", g["files"]["apps/mobile/src/a.ts"]["why"])

    def test_every_import_form_and_path_style_is_followed(self):
        tree = {
            "apps/mobile/src/screens/Home.tsx": (
                "import type { T } from '@/lib/types';\n"
                "export * from '../lib/reexported';\n"
                "import '@/lib/sideEffect';\n"
                "const lazy = import('../lib/lazy');\n"
                "const old = require('../lib/old');\n"
                "import { palette } from '@forgeai/theme';\n"
                "import { radius } from '@forgeai/theme/scales';\n"
                "import { util } from '../lib/esm.js';\n"
                "import {\n  a,\n  b,\n} from '../lib/multi';\n"
                "import folder from '../lib/folder';\n"
                "navigator.serviceWorker.register('/sw.js');\n"),
            "apps/mobile/src/lib/types.ts": "", "apps/mobile/src/lib/reexported.ts": "",
            "apps/mobile/src/lib/sideEffect.ts": "", "apps/mobile/src/lib/lazy.tsx": "",
            "apps/mobile/src/lib/old.js": "", "apps/mobile/src/lib/esm.ts": "", "apps/mobile/src/lib/multi.ts": "",
            "apps/mobile/src/lib/folder/index.ts": "",
            "packages/theme/package.json": json.dumps({"name": "@forgeai/theme", "main": "src/index.ts"}),
            "packages/theme/src/index.ts": "", "packages/theme/src/scales.ts": "",
            "apps/dashboard/src/pwa.ts": "navigator.serviceWorker.register('/sw.js');",
            "apps/dashboard/public/sw.js": "",
        }
        g = gaps_of(tree, [feature("F-home", "apps/mobile/src/screens/Home.tsx"),
                           feature("F-pwa", "apps/dashboard/src/pwa.ts")])
        linked = {p for p, r in g["files"].items() if r["status"] == "linked"}
        self.assertEqual(linked, {p for p in tree if p not in ("apps/mobile/src/screens/Home.tsx",
                                                               "apps/dashboard/src/pwa.ts")
                                  and not p.endswith("package.json")})
        self.assertEqual(g["files"]["apps/dashboard/public/sw.js"]["features"], ["F-pwa"])

    def test_the_assets_alias_points_at_the_assets_folder(self):
        files = {"apps/mobile/assets/data/x.ts", "apps/mobile/src/assets/data/x.ts"}
        self.assertEqual(sm.resolve("apps/mobile/src/a.tsx", "@/assets/data/x", files, {}),
                         "apps/mobile/assets/data/x.ts")
        self.assertEqual(sm.resolve("apps/mobile/src/a.tsx", "@/assets/data/x.ts", files, {}),
                         "apps/mobile/assets/data/x.ts")

    def test_comments_and_web_addresses_never_link(self):
        tree = {"apps/mobile/src/Screen.tsx": "// import a from './old';\n/* import b from './old2'; */\n"
                                              "fetch('https://x.example/old3.js');\n"
                                              "const n = 1; // router.push('/member/1')\n"
                                              "/* supabase.functions.invoke('lonely') */\n",
                "apps/mobile/src/old.ts": "", "apps/mobile/src/old2.ts": "", "apps/mobile/src/old3.js": "",
                "apps/mobile/src/app/member/[id].tsx": "", "supabase/functions/lonely/index.ts": ""}
        g = gaps_of(tree, [feature("F-1", "apps/mobile/src/Screen.tsx")])
        self.assertEqual({r["status"] for r in g["files"].values()}, {"needs-person"})

    def test_a_comment_start_inside_a_line_comment_or_a_string_never_hides_imports(self):
        # found on the real code (deploy/hq/api.js, 16 Dec 2026): "(/api/*)" in its first comment line
        tree = {"deploy/hq/api.js": "// HQ's JSON API (/api/*), for the HQ page only.\n\n"
                                    "import { backupAlert } from './backupWatch.js';\n"
                                    "const glob = 'src/*'; import { a } from './after.js'; /* done */\n",
                "deploy/hq/backupWatch.js": "", "deploy/hq/after.js": ""}
        g = gaps_of(tree, [feature("F-hq-api", "deploy/hq/api.js")])
        self.assertEqual({p: r["features"] for p, r in g["files"].items()},
                         {"deploy/hq/backupWatch.js": ["F-hq-api"], "deploy/hq/after.js": ["F-hq-api"]})

    def test_a_page_links_its_scripts_and_styles(self):
        tree = {"apps/hq/public/index.html": '<link href="style.css"><script src="/new.js"></script>'
                                             '<a href="https://x.example/a.js">',
                "apps/hq/public/style.css": "", "apps/hq/public/new.js": ""}
        g = gaps_of(tree, [feature("F-hq", "apps/hq/public/index.html")])
        self.assertEqual(g["files"]["apps/hq/public/new.js"]["status"], "linked")
        self.assertEqual(g["files"]["apps/hq/public/style.css"]["status"], "linked")

    def test_a_new_router_screen_is_linked_through_the_paths_that_open_it(self):
        tree = {"apps/mobile/src/app/(tabs)/member/[id].tsx": "",
                "apps/mobile/src/app/(tabs)/plan/index.tsx": "",
                "apps/mobile/src/app/(tabs)/index.tsx": "",
                "apps/mobile/src/screens/List.tsx": "router.push(`/member/${m.id}`);\n"
                                                    "<Link href={{ pathname: '/(tabs)/plan' }} />;\n"
                                                    "const parts = url.split('/');\n"}
        g = gaps_of(tree, [feature("F-list", "apps/mobile/src/screens/List.tsx")])
        for screen in ("apps/mobile/src/app/(tabs)/member/[id].tsx", "apps/mobile/src/app/(tabs)/plan/index.tsx"):
            self.assertEqual((g["files"][screen]["how"], g["files"][screen]["features"]), ("uses", ["F-list"]))
        # "/" alone never links the home screen
        self.assertEqual(g["files"]["apps/mobile/src/app/(tabs)/index.tsx"]["why"],
                         "router screen: no app code opens its path")

    def test_a_server_function_is_linked_through_the_calls_that_use_it(self):
        tree = {"supabase/functions/phone-account/index.ts": "import { cors } from '../_shared/cors.ts';",
                "supabase/functions/_shared/cors.ts": "",
                "supabase/functions/plus-check/index.ts": "",
                "apps/mobile/src/cloud/account.ts": "await supabase.functions.invoke('phone-account', { body });",
                "apps/dashboard/src/plus.ts": "fetch(`${URL}/functions/v1/plus-check`);"}
        g = gaps_of(tree, [feature("F-acct", "apps/mobile/src/cloud/account.ts"),
                           feature("F-plus", "apps/dashboard/src/plus.ts")])
        self.assertEqual(g["files"]["supabase/functions/phone-account/index.ts"]["features"], ["F-acct"])
        self.assertEqual(g["files"]["supabase/functions/plus-check/index.ts"]["features"], ["F-plus"])
        self.assertEqual((g["files"]["supabase/functions/_shared/cors.ts"]["features"],
                          g["files"]["supabase/functions/_shared/cors.ts"]["hops"]), (["F-acct"], 2))

    def test_a_worker_file_is_linked_through_its_settings(self):
        tree = {"deploy/hq/wrangler.jsonc": '{\n  "name": "hq",\n  "main": "src/index.js"\n}',
                "deploy/hq/src/index.js": "", "deploy/gate/wrangler.toml": 'main = "worker.js"',
                "deploy/gate/worker.js": ""}
        g = gaps_of(tree, [feature("F-hq", "deploy/hq/wrangler.jsonc"), feature("F-gate", "deploy/gate/wrangler.toml")])
        self.assertEqual(g["files"]["deploy/hq/src/index.js"]["features"], ["F-hq"])
        self.assertEqual(g["files"]["deploy/gate/worker.js"]["features"], ["F-gate"])

    def test_shared_code_used_everywhere_shows_its_top_features_and_a_count(self):
        tree = {"apps/mobile/src/wide.ts": ""}
        feats = []
        for i in range(40):
            p = f"apps/mobile/src/s{i:02d}.tsx"
            tree[p] = "import w from './wide';"
            feats.append(feature(f"F-{i:02d}", p))
        g = gaps_of(tree, feats)
        r = g["files"]["apps/mobile/src/wide.ts"]
        self.assertEqual((len(r["features"]), r["feature_count"]), (25, 40))
        self.assertEqual((r["via_count"], len(r["via"])), (40, sm.MAX_VIA))
        self.assertIn("and 35 more", sm.to_markdown(g, feats))


class DatabaseLinks(unittest.TestCase):
    OLD = "supabase/migrations/0100_members.sql"
    OLD_FN = "supabase/migrations/0101_join_fn.sql"
    NEW = "supabase/migrations/0200_new.sql"

    def tree(self, new_sql):
        return {self.OLD: "create table if not exists public.members (id uuid);\n"
                          "create table public.gyms (id uuid);\n"
                          "create view public.member_stats as select 1;",
                self.OLD_FN: "create or replace function public.join_gym(p uuid) returns void as $$ "
                             "update public.members set gym = p; $$ language sql;",
                self.NEW: new_sql}

    def features(self):
        return [feature("F-members", self.OLD), feature("F-join", self.OLD_FN)]

    def linked(self, sql):
        return gaps_of(self.tree(sql), self.features())["files"][self.NEW]

    def test_a_shared_function_links_first(self):
        r = self.linked("create or replace function public.join_gym(p uuid) returns void as $$ "
                        "insert into public.gyms values (p); $$ language sql;")
        self.assertEqual((r["status"], r["how"], r["shared"], r["features"]),
                         ("linked", "database", ["function join_gym"], ["F-join"]))

    def test_a_shared_table_links_when_no_function_is_shared(self):
        r = self.linked('alter table "public"."members" add column note text;')
        self.assertEqual((r["status"], r["shared"], r["features"]), ("linked", ["members"], ["F-join", "F-members"]))

    def test_the_rarest_shared_table_wins(self):
        # members is touched by two mapped changes, gyms by one
        r = self.linked("alter table public.members add column a int;\nalter table public.gyms add column b int;")
        self.assertEqual((r["shared"], r["via"], r["features"]), (["gyms"], [self.OLD], ["F-members"]))

    def test_a_view_counts_like_a_table(self):
        r = self.linked("create or replace view public.member_stats as select 2;")
        self.assertEqual((r["shared"], r["features"]), (["member_stats"], ["F-members"]))

    def test_helpers_and_tables_that_live_only_while_a_change_runs_never_link(self):
        tree = self.tree("create function pg_temp.swap() returns void as $$ select 1; $$ language sql;\n"
                         "create temp table ids (id uuid);\ninsert into ids select 1;")
        tree["supabase/migrations/0150_old_swap.sql"] = ("create function pg_temp.swap() returns int as $$ select 2; "
                                                         "$$ language sql;\ncreate temporary table ids (id uuid);")
        feats = self.features() + [feature("F-swap", "supabase/migrations/0150_old_swap.sql")]
        r = gaps_of(tree, feats)["files"][self.NEW]
        self.assertEqual((r["status"], r["touches"]), ("needs-person", []))

    def test_aliases_reads_comments_and_trigger_calls_never_link_database_changes(self):
        sql = ("-- alter table members\n/* update gyms */\n"
               "create table public.notes (id uuid);\n"
               "create trigger t after insert on public.notes for each row execute function public.join_gym();\n"
               "select * from public.members m join public.gyms g on g.id = m.gym;\n")
        r = self.linked(sql)
        self.assertEqual((r["status"], r["touches"]), ("needs-person", ["notes"]))
        self.assertIn("no function or table shared", r["why"])

    def test_the_two_databases_never_link_to_each_other(self):
        tree = self.tree("select 1;")
        tree["deploy/panel/migrations/0021_members.sql"] = "CREATE TABLE IF NOT EXISTS members (id TEXT);"
        r = gaps_of(tree, self.features())["files"]["deploy/panel/migrations/0021_members.sql"]
        self.assertEqual((r["area"], r["status"]), ("Website database changes (D1)", "needs-person"))


class GoneAndStable(unittest.TestCase):
    def test_a_map_row_that_points_at_a_missing_file_is_listed(self):
        tree = {"apps/mobile/src/b.ts": ""}
        feats = [feature("F-1", "apps/mobile/src/a.ts:3"), feature("F-2", "apps/mobile/src/a.ts"),
                 feature("F-3", "apps/mobile/src/c.ts")]
        g = gaps_of(tree, feats, renames={"apps/mobile/src/a.ts": "apps/mobile/src/b.ts", "apps/mobile/src/c.ts": ""})
        self.assertEqual(g["gone"]["apps/mobile/src/a.ts"], {"features": ["F-1", "F-2"],
                                                             "renamed_to": "apps/mobile/src/b.ts"})
        self.assertEqual(g["gone"]["apps/mobile/src/c.ts"], {"features": ["F-3"]})
        self.assertEqual(g["counts"]["gone"], 2)
        self.assertIn("It was renamed to `apps/mobile/src/b.ts`", sm.to_markdown(g, feats))

    def test_same_code_same_gap_list(self):
        tree = {GYM_FIRST: "", WELCOME: "import g from './gymFirst';", "supabase/migrations/1.sql": "select 1;"}
        feats = [feature("F-1", WELCOME)]
        a, b = gaps_of(tree, feats), gaps_of(dict(reversed(list(tree.items()))), list(feats))
        self.assertEqual(sm.to_json(a), sm.to_json(b))
        self.assertEqual(sm.to_markdown(a, feats), sm.to_markdown(b, feats))
        json.loads(sm.to_json(a))  # valid JSON
        self.assertNotRegex(sm.to_json(a) + sm.to_markdown(a, feats), r"20\d\d-\d\d-\d\d")


# Every git run in these tests acts like git on the GitHub runner (Linux): it keeps line endings as they are.
# Git for Windows turns on core.autocrlf in its own settings file; then a rewritten file with the same text can
# look changed to `git status` while `git add` finds nothing.
RUNNER_GIT = {"GIT_CONFIG_COUNT": "1", "GIT_CONFIG_KEY_0": "core.autocrlf", "GIT_CONFIG_VALUE_0": "false"}


def git(root, *args):
    subprocess.run(["git", "-C", root, "-c", "user.name=t", "-c", "user.email=t@t", *args], check=True,
                   capture_output=True, env=dict(os.environ, **RUNNER_GIT))


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


class RepoRuns(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.mkdtemp()
        git(self.root, "init", "-q")
        self.put(WELCOME, "import g from './gymFirst';")
        self.put(GYM_FIRST, "export default 1;")
        self.put(sm.FEATURES, json.dumps([feature("F-phone-100", WELCOME)]))
        git(self.root, "add", "-A")

    def tearDown(self):
        shutil.rmtree(self.root, ignore_errors=True)

    def put(self, rel, text):
        p = os.path.join(self.root, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8", newline="\n") as f:
            f.write(text)

    def read(self, rel):
        with open(os.path.join(self.root, rel), encoding="utf-8", newline="") as f:
            return f.read()

    def test_the_check_mode_finds_an_out_of_date_gap_list_and_the_map_is_never_written(self):
        before = self.read(sm.FEATURES)
        self.assertEqual(sm.main(["--root", self.root, "--check"]), 1)  # no gap list yet
        self.assertEqual(sm.main(["--root", self.root]), 0)
        self.assertIn(GYM_FIRST, json.loads(self.read(sm.GAPS_JSON))["files"])
        self.assertNotIn("\r\n", self.read(sm.GAPS_MD))
        self.assertEqual(sm.main(["--root", self.root, "--check"]), 0)
        self.put("apps/mobile/src/brandNew.ts", "")
        git(self.root, "add", "-A")
        self.assertEqual(sm.main(["--root", self.root, "--check"]), 1)
        self.assertEqual(self.read(sm.FEATURES), before)

    def test_a_renamed_file_is_found_in_the_history(self):
        git(self.root, "commit", "-q", "-m", "one")
        git(self.root, "mv", GYM_FIRST, "apps/mobile/src/onboarding/gymPick.ts")
        git(self.root, "commit", "-q", "-m", "two")
        self.assertEqual(sm.renamed_to(self.root, GYM_FIRST), "apps/mobile/src/onboarding/gymPick.ts")
        self.assertEqual(sm.renamed_to(self.root, "apps/mobile/src/never.ts"), "")


WORKFLOW = os.path.join(HERE, "..", "..", ".github", "workflows", "system-map.yml")
PUSH_STEP = "- name: Push to land/system-map and start the build check"
MAP_FILES = "docs/system-map/impact.json docs/system-map/gaps.json docs/system-map/GAPS.md"
FAKE_TOOL = '''import os, subprocess, sys
n = len([p for p in subprocess.run(["git", "ls-files"], capture_output=True, text=True).stdout.split()
         if p.startswith("apps/")])
line = "%d app code files" % n
if "--counts" in sys.argv:
    print(line)
    sys.exit(0)
with open("docs/system-map/gaps.json", "w", newline="\\n") as f:
    f.write('{"files": %d}\\n' % n)
with open("docs/system-map/GAPS.md", "w", newline="\\n") as f:
    f.write(line + "\\n")
'''
FAKE_TEST = "import unittest\n\n\nclass T(unittest.TestCase):\n    def test_ok(self):\n        pass\n"
INDEX = '{"journeys": 1}\n'
BASH = shutil.which("bash") or "bash"  # on Windows: Git's bash from PATH, never System32's


def push_step_script():
    """The `run:` block of the job's push step, exactly as GitHub runs it."""
    with open(WORKFLOW, encoding="utf-8") as f:
        lines = f.read().splitlines()
    start = next(i for i, line in enumerate(lines) if line.strip() == PUSH_STEP)
    run = next(i for i in range(start, len(lines)) if lines[i].strip() == "run: |")
    indent = len(lines[run + 1]) - len(lines[run + 1].lstrip())
    body = []
    for line in lines[run + 1:]:
        if line.strip() and len(line) - len(line.lstrip()) < indent:
            break
        body.append(line[indent:])
    return "\n".join(body) + "\n"


@unittest.skipUnless(os.name != "nt" or os.environ.get("SYSTEM_MAP_BASH_TESTS") == "1",
                     "the job's push step is bash: runs in GitHub Actions (set SYSTEM_MAP_BASH_TESTS=1 to run here)")
class JobPushStep(unittest.TestCase):
    """The System map job's push step (.github/workflows/system-map.yml) run for real in bash, against a local
    "origin" repo, with stand-ins for node (the connection index script) and gh. The repo's gap list tool is a
    stand-in too: it counts the files under apps/."""

    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.origin = os.path.join(self.tmp, "origin.git")
        self.seed = os.path.join(self.tmp, "seed")
        self.work = os.path.join(self.tmp, "work")
        self.bin = os.path.join(self.tmp, "bin")
        self.runner = os.path.join(self.tmp, "runner")
        for d in (self.bin, self.runner):
            os.makedirs(d)
        self.gh_log = os.path.join(self.tmp, "gh.log")
        self.summary = os.path.join(self.tmp, "summary.md")
        self.stub("node", '#!/bin/sh\ncase " $* " in *" --check "*) exit 0;; esac\n'
                          "printf '%s' '" + INDEX.strip() + "' > docs/system-map/impact.json\n"
                          "printf '\\n' >> docs/system-map/impact.json\n")
        self.stub("gh", '#!/bin/sh\necho "$*" >> "$GH_LOG"\n')
        self.stub("python3", '#!/bin/sh\nexec "%s" "$@"\n' % sys.executable.replace("\\", "/"))
        git(self.tmp, "init", "-q", "--bare", "--initial-branch=main", self.origin)
        git(self.tmp, "clone", "-q", self.origin, self.seed)
        git(self.seed, "checkout", "-q", "-b", "main")
        for rel, text in (("scripts/ci/system_map.py", FAKE_TOOL), ("scripts/ci/test_system_map.py", FAKE_TEST),
                          ("docs/system-map/impact.json", INDEX), ("apps/a.ts", "")):
            self.put(self.seed, rel, text)
        self.commit(self.seed, "A")

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def stub(self, name, text):
        p = os.path.join(self.bin, name)
        with open(p, "w", encoding="utf-8", newline="\n") as f:
            f.write(text)
        os.chmod(p, 0o755)

    def put(self, root, rel, text):
        p = os.path.join(root, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8", newline="\n") as f:
            f.write(text)

    def commit(self, root, msg):
        git(root, "add", "-A")
        git(root, "commit", "-q", "-m", msg)
        git(root, "push", "-q", "origin", "HEAD:refs/heads/main")
        return self.out(root, "rev-parse", "HEAD")

    def out(self, root, *args):
        return subprocess.run(["git", "-C", root, *args], capture_output=True, text=True,
                              env=dict(os.environ, **RUNNER_GIT)).stdout.strip()

    def build_at_newest_main(self):
        """What the job does before its push step: start from the newest main and build the map files."""
        git(self.tmp, "clone", "-q", self.origin, self.work)
        git(self.work, "checkout", "-q", "--detach", "origin/main")
        env = self.env()
        for cmd in (["node", "docs/system-map/_tools/impact.mjs"], ["python3", "scripts/ci/system_map.py"]):
            subprocess.run([BASH, "-c", " ".join(cmd)], cwd=self.work, env=env, check=True, capture_output=True)

    def env(self):
        env = dict(os.environ, MAP_FILES=MAP_FILES, RUNNER_TEMP=self.runner, GITHUB_RUN_ID="123", GH_TOKEN="x",
                   GH_LOG=self.gh_log, GITHUB_STEP_SUMMARY=self.summary, **RUNNER_GIT)
        env["PATH"] = self.bin + os.pathsep + env.get("PATH", "")
        return env

    def run_push_step(self):
        script = os.path.join(self.tmp, "step.sh")
        with open(script, "w", encoding="utf-8", newline="\n") as f:
            f.write(push_step_script())
        r = subprocess.run([BASH, "-e", script], cwd=self.work, env=self.env(), capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        return r.stdout

    def gh_calls(self):
        return read(self.gh_log) if os.path.exists(self.gh_log) else ""

    def test_something_new_is_one_commit_of_map_files_on_land_system_map_and_the_build_check_starts(self):
        main = self.out(self.seed, "rev-parse", "HEAD")
        self.build_at_newest_main()
        out = self.run_push_step()
        branch = self.out(self.seed, "ls-remote", "origin", "refs/heads/land/system-map").split()[0]
        git(self.seed, "fetch", "-q", "origin")
        self.assertEqual(self.out(self.seed, "rev-parse", branch + "^"), main)
        self.assertEqual(self.out(self.seed, "show", "--name-only", "--format=", branch).split(),
                         ["docs/system-map/GAPS.md", "docs/system-map/gaps.json"])
        self.assertIn("1 app code files", self.out(self.seed, "log", "-1", "--format=%B", branch))
        self.assertEqual(self.gh_calls().strip(), "workflow run ci.yml --ref land/system-map")
        self.assertIn("Pushed", out)
        self.assertIn("land/system-map", read(self.summary))

    def test_main_moves_during_a_run(self):
        self.build_at_newest_main()
        self.put(self.seed, "apps/b.ts", "")  # main gets a new commit while the run builds
        newest = self.commit(self.seed, "B")
        out = self.run_push_step()
        self.assertIn(f"Main moved to {newest[:12]} during the run: building again from it (try 1).", out)
        branch = self.out(self.seed, "ls-remote", "origin", "refs/heads/land/system-map").split()[0]
        git(self.seed, "fetch", "-q", "origin")
        self.assertEqual(self.out(self.seed, "rev-parse", branch + "^"), newest)
        self.assertIn("2 app code files", self.out(self.seed, "log", "-1", "--format=%B", branch))

    def test_a_run_with_nothing_new_pushes_nothing_and_deletes_a_waiting_map_branch(self):
        self.put(self.seed, "docs/system-map/gaps.json", '{"files": 1}\n')  # main already holds the current files
        self.put(self.seed, "docs/system-map/GAPS.md", "1 app code files\n")
        current = self.commit(self.seed, "map files")
        git(self.seed, "push", "-q", "origin", current + "~1:refs/heads/land/system-map")  # an older waiting branch
        self.build_at_newest_main()
        out = self.run_push_step()
        self.assertIn(f"The map is already current at {current[:12]}: nothing to land. Deleted the waiting "
                      "land/system-map, which was older.", out)
        self.assertEqual(self.out(self.seed, "ls-remote", "origin", "refs/heads/land/system-map"), "")
        self.assertEqual(self.gh_calls(), "")


if __name__ == "__main__":
    unittest.main()
