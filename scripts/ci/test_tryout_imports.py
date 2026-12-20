"""The import scanner of the code try-out (R-1099 12a A2.2, task 2.3; rows TF-016, TF-028).

A temp tree only (no git, no network, no npm); seconds.
"""
import os
import shutil
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import tryout_imports as TI  # noqa: E402


class Tree(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.mkdtemp(prefix="tryout-imports-")
        self.addCleanup(shutil.rmtree, self.root, ignore_errors=True)
        self.w("apps/app/tsconfig.json", '{\n  // a comment\n  "compilerOptions": {"paths": {"@/*": ["./src/*"]}}\n}\n')
        self.w("apps/app/vitest.config.ts",
               "import path from 'path';\nexport default { resolve: { alias: {\n"
               "  '~lib': path.resolve(__dirname, 'src/lib'),\n  'flat': 'src/flat.ts',\n} } };\n")

    def w(self, rel, text=""):
        p = os.path.join(self.root, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(text)

    def reached(self, test):
        return TI.reached(test, self.root)

    def test_each_of_the_four_import_forms(self):
        self.w("apps/app/src/a.ts")
        self.w("apps/app/src/b.ts")
        self.w("apps/app/src/c.ts")
        self.w("apps/app/src/d.ts")
        self.w("apps/app/test/x.test.ts",
               "import { a } from '../src/a';\nexport { b } from '../src/b';\nconst c = require('../src/c');\n"
               "const d = await import('../src/d');\n")
        self.assertEqual(self.reached("apps/app/test/x.test.ts"),
                         {"apps/app/src/a.ts", "apps/app/src/b.ts", "apps/app/src/c.ts", "apps/app/src/d.ts"})

    def test_a_multi_line_import_and_a_side_effect_import(self):
        self.w("apps/app/src/a.ts")
        self.w("apps/app/src/e.ts")
        self.w("apps/app/test/x.test.ts", "import {\n  one,\n  two,\n} from '../src/a';\nimport '../src/e';\n")
        self.assertEqual(self.reached("apps/app/test/x.test.ts"), {"apps/app/src/a.ts", "apps/app/src/e.ts"})

    def test_a_file_and_a_folder_index(self):
        self.w("apps/app/src/a.ts")
        self.w("apps/app/src/dir/index.ts")
        self.w("apps/app/src/t.tsx")
        self.w("apps/app/src/m.mjs")
        self.w("apps/app/src/x.test.ts", "import './a';\nimport './dir';\nimport './t';\nimport './m';\n")
        self.assertEqual(self.reached("apps/app/src/x.test.ts"),
                         {"apps/app/src/a.ts", "apps/app/src/dir/index.ts", "apps/app/src/t.tsx",
                          "apps/app/src/m.mjs"})

    def test_a_tsconfig_alias_and_vitest_aliases(self):
        self.w("apps/app/src/x.ts")
        self.w("apps/app/src/lib/y.ts")
        self.w("apps/app/src/flat.ts")
        self.w("apps/app/test/x.test.ts", "import '@/x';\nimport '~lib/y';\nimport 'flat';\n")
        self.assertEqual(self.reached("apps/app/test/x.test.ts"),
                         {"apps/app/src/x.ts", "apps/app/src/lib/y.ts", "apps/app/src/flat.ts"})

    def test_a_glob_in_a_tsconfig_string_is_not_a_comment(self):
        # apps/mobile/tsconfig.json: "@/*" then "**/*.ts" read as /* ... */ dropped the paths (found on the real repo).
        self.w("apps/app/tsconfig.json", '{\n  /* block */\n  "compilerOptions": {"paths": {"@/*": ["./src/*"]}},\n'
               '  "include": ["**/*.ts"] // a comment\n}\n')
        self.w("apps/app/src/x.ts")
        self.w("apps/app/test/x.test.ts", "import * as x from '@/x';\n")
        self.assertEqual(self.reached("apps/app/test/x.test.ts"), {"apps/app/src/x.ts"})

    def test_a_package_is_never_followed(self):
        self.w("apps/app/node_modules/pkg/index.js", "import '../../src/a';\n")
        self.w("node_modules/pkg/index.js")
        self.w("apps/app/test/x.test.ts", "import pkg from 'pkg';\nimport { z } from 'zod';\n")
        self.assertEqual(self.reached("apps/app/test/x.test.ts"), set())

    def test_imports_are_followed_transitively(self):
        self.w("apps/app/src/c.ts")
        self.w("apps/app/src/b.ts", "import { c } from './c';\n")
        self.w("apps/app/test/a.test.ts", "import { b } from '../src/b';\n")
        self.assertEqual(self.reached("apps/app/test/a.test.ts"), {"apps/app/src/b.ts", "apps/app/src/c.ts"})

    def test_a_cycle_ends(self):
        self.w("apps/app/src/b.ts", "import './c';\n")
        self.w("apps/app/src/c.ts", "import './b';\n")
        self.w("apps/app/test/a.test.ts", "import '../src/b';\n")
        self.assertEqual(self.reached("apps/app/test/a.test.ts"), {"apps/app/src/b.ts", "apps/app/src/c.ts"})

    def test_a_template_string_import_is_not_found(self):
        self.w("apps/app/src/a.ts")
        self.w("apps/app/test/x.test.ts", "const n = 'a';\nawait import(`../src/${n}`);\n")
        self.assertEqual(self.reached("apps/app/test/x.test.ts"), set())


    # Task 2.9 replay of TF-028 (20 Dec 2026): a test that reads a source file by its path (readFileSync) is
    # affected by that file. Only the test file's own strings count; a read file is not followed.
    def test_a_source_file_read_by_path_from_src(self):
        self.w("apps/app/src/app/session/add-exercise.tsx", "import '../../dep';\n")
        self.w("apps/app/src/dep.ts")
        self.w("apps/app/test/tracker/r705.test.ts",
               "import { readFileSync } from 'node:fs';\nimport { join } from 'node:path';\n"
               "const SRC = join(__dirname, '..', '..', 'src');\n"
               "const read = (p: string) => readFileSync(join(SRC, p), 'utf8');\n"
               "const src = read('app/session/add-exercise.tsx');\n")
        self.assertEqual(self.reached("apps/app/test/tracker/r705.test.ts"),
                         {"apps/app/src/app/session/add-exercise.tsx"})

    def test_a_source_file_read_by_path_from_the_app(self):
        self.w("apps/app/src/app/library/new.tsx")
        self.w("apps/app/test/tracker/choices.test.ts",
               "const read = (p: string): string => readFileSync(join(__dirname, '..', '..', p), 'utf8');\n"
               "const f = read(\"src/app/library/new.tsx\");\n")
        self.assertEqual(self.reached("apps/app/test/tracker/choices.test.ts"), {"apps/app/src/app/library/new.tsx"})

    def test_a_path_string_that_names_no_file_and_one_outside_a_test(self):
        self.w("apps/app/src/c.ts")
        self.w("apps/app/src/b.ts", "const p = 'src/c.ts';\n")
        self.w("apps/app/test/x.test.ts", "import '../src/b';\nconst gone = 'src/gone.tsx';\n")
        self.assertEqual(self.reached("apps/app/test/x.test.ts"), {"apps/app/src/b.ts"})


class ResultKey(unittest.TestCase):
    BLOBS = {"apps/app/test/x.test.ts": "t1", "apps/app/src/a.ts": "a1", "apps/app/src/b.ts": "b1",
             "apps/other/src/z.ts": "z1"}

    def key(self, vitest_only=False):
        return TI.result_key("apps/app/test/x.test.ts", {"apps/app/src/a.ts"},
                             ["apps/app/src/a.ts", "apps/app/src/b.ts", "apps/other/src/z.ts"], "K",
                             vitest_only, blob=self.BLOBS.get)

    def test_the_key_holds_the_reached_changed_files_only(self):
        self.assertEqual(self.key(), {"test": "t1", "changed": {"apps/app/src/a.ts": "a1"}, "app_key": "K"})

    def test_vitest_only_holds_every_changed_file_of_the_app(self):
        self.assertEqual(self.key(True)["changed"], {"apps/app/src/a.ts": "a1", "apps/app/src/b.ts": "b1"})

    def test_the_key_holds_no_branch(self):
        # Same inputs on lab/x and land/x give the same dict: nothing in the key names a branch.
        for branch in ("lab/x", "land/x"):
            os.environ["GITHUB_REF_NAME"] = branch
            try:
                self.assertEqual(self.key(), {"test": "t1", "changed": {"apps/app/src/a.ts": "a1"}, "app_key": "K"})
            finally:
                os.environ.pop("GITHUB_REF_NAME", None)


if __name__ == "__main__":
    unittest.main()
