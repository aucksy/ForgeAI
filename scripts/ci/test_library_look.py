"""R-1416: the weekly look for libraries with a known security hole (library_look.py). No network."""
import io
import json
import pathlib
import sys
import unittest
from contextlib import redirect_stdout

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import library_look as look  # noqa: E402

LOCK = {'packages': {
    '': {'devDependencies': {'dev-only': '1'}},
    'apps/a': {'dependencies': {'one': '1', '@expo/cli': '1'}, 'devDependencies': {'dev-only': '1'}},
    'node_modules/a': {'link': True, 'resolved': 'apps/a'},
    'node_modules/one': {'version': '1.0.0', 'dependencies': {'deep': '1'}},
    'node_modules/one/node_modules/deep': {'version': '2.0.0', 'dependencies': {'top': '1', 'a': '1'}},
    'node_modules/deep': {'version': '9.9.9'},
    'node_modules/top': {'version': '3.0.0', 'dependencies': {'one': '1'}},
    'node_modules/@expo/cli': {'version': '1.0.0', 'dependencies': {'only-tool': '1'}},
    'node_modules/only-tool': {'version': '1.0.0'},
    'node_modules/dev-only': {'version': '1.0.0'},
}}


def note(i='GHSA-1', severity='HIGH', withdrawn=False):
    return {'id': i, 'severity': severity, 'withdrawn': withdrawn, 'name': 'x', 'version': '1', 'repaired': [], 'words': ''}


class LibraryLook(unittest.TestCase):
    def test_only_what_is_in_our_products_with_the_version_that_is_really_used(self):
        self.assertEqual(look.npm_packages(LOCK), {('one', '1.0.0'), ('deep', '2.0.0'), ('top', '3.0.0')})

    def test_gradle_lines_with_a_full_version(self):
        text = '  implementation "com.google.guava:guava:32.0.1-android"\n  testImplementation "a:b:1"\n  api(platform("c:d:2.1"))\n  implementation project(":x")\n'
        self.assertEqual(look.gradle_packages(text), {('com.google.guava:guava', '32.0.1-android'), ('c:d', '2.1')})

    def test_high_and_critical_count_until_somebody_read_them_and_again_after_the_day(self):
        self.assertEqual([len(look.open_ids([note(severity=s)], {}, '2026-12-30')) for s in ('HIGH', 'CRITICAL', 'MODERATE', '')], [1, 1, 0, 0])
        self.assertEqual(len(look.open_ids([note(i='MAL-2025-1', severity='')], {}, '2026-12-30')), 1, 'a package that was taken over')
        self.assertEqual(look.open_ids([note(withdrawn=True)], {}, '2026-12-30'), [])
        ok = {'GHSA-1': {'why': 'read', 'until': '2026-12-30'}}
        self.assertEqual(look.open_ids([note()], ok, '2026-12-30'), [])
        self.assertEqual(len(look.open_ids([note()], ok, '2026-12-31')), 1)
        self.assertEqual(len(look.open_ids([note()], {'GHSA-1': {'until': '2099-01-01'}}, '2026-12-30')), 1, 'no reason = not accepted')

    def run_with(self, ask, *argv):
        out = io.StringIO()
        with redirect_stdout(out):
            code = look.main(list(argv), ask)
        return code, out.getvalue()

    def test_the_end_code_and_that_the_cloud_prints_no_name(self):
        def bad(path, body=None):
            if body is None:
                return {'summary': 'very bad', 'database_specific': {'severity': 'CRITICAL'}, 'affected': []}
            return {'results': [{'vulns': [{'id': 'GHSA-new'}]} if i == 0 else {} for i, _ in enumerate(body['queries'])]}

        name = look.packages_of()[0][1]
        code, text = self.run_with(bad, '--count')
        self.assertEqual(code, 3)
        self.assertRegex(text, r'^\d+ packages read\. 1 need a look\.\n$')
        code, text = self.run_with(bad)
        self.assertEqual(code, 3)
        self.assertIn(name, text)
        self.assertEqual(self.run_with(lambda path, body=None: {'results': [{} for _ in body['queries']]}, '--count')[0], 0)

    def test_a_list_that_does_not_answer_is_not_all_well(self):
        def down(path, body=None):
            raise OSError('no net')

        self.assertEqual(self.run_with(down)[0], 2)
        self.assertEqual(self.run_with(lambda path, body=None: {'results': []})[0], 2)

    def test_each_accepted_one_has_a_reason_and_a_day(self):
        for key, a in json.loads(look.ACCEPTED.read_text(encoding='utf-8')).items():
            self.assertRegex(key, r'^GHSA-[\w-]+$')
            self.assertGreater(len(a['why']), 20)
            self.assertRegex(a['until'], r'^20\d\d-\d\d-\d\d$')


if __name__ == '__main__':
    unittest.main()
