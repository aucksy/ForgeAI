"""A changed flow cannot weaken itself silently (R-1099 12a A5.4).

flow_weaken.py compares each changed flow with its copy at the base: fewer checks, a check that gains
`optional: true` or a `when:`, or looked-for words widened to `.*` are refused, unless a `# removed-check: <why>`
line sits within the 3 lines above the place. A new flow, or one that only adds checks, passes. Seconds, temp git
repos only.
"""
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import flow_weaken as fw  # noqa: E402

BASE = """appId: com.mettleup.app
---
- launchApp
- assertVisible: "Up next: Bench Press"
- tapOn: Start
- assertVisible:
    text: "Workout started"
- extendedWaitUntil:
    visible: "Rest timer"
    timeout: 10000
"""

DROP = BASE.replace('- assertVisible:\n    text: "Workout started"\n', "")
OPTIONAL = BASE.replace('    text: "Workout started"\n', '    text: "Workout started"\n    optional: true\n')
WHEN = BASE.replace('- assertVisible:\n    text: "Workout started"\n',
                    '- runFlow:\n    when:\n      visible: "Start"\n    commands:\n'
                    '      - assertVisible:\n          text: "Workout started"\n')
WIDEN = BASE.replace('"Up next: Bench Press"', '".*"')
WHY = "# removed-check: the card is gone from this screen\n"
WIDEN_WHY = BASE.replace('- assertVisible: "Up next: Bench Press"', WHY + '- assertVisible: ".*"')
DROP_WHY = BASE.replace('- assertVisible:\n    text: "Workout started"\n', WHY)
MORE = BASE + '- assertNotVisible: "Something went wrong"\n'
# The scroll lint's own fix: a bare check becomes the shared scroll helper, which ends in assertVisible "${FIND}".
SEE = BASE.replace('- assertVisible:\n    text: "Workout started"\n',
                   '- runFlow:\n    file: sub-see.yaml\n    env:\n      FIND: "Workout started"\n')


class Repo(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.d, ignore_errors=True)
        self.git("init", "-q")
        self.git("config", "user.email", "t@t")
        self.git("config", "user.name", "t")
        for folder in ("apps/mobile/qa", ".maestro/ios"):
            os.makedirs(os.path.join(self.d, folder))

    def git(self, *a):
        return subprocess.run(["git", *a], cwd=self.d, check=True, capture_output=True, text=True).stdout.strip()

    def commit(self, rel, text):
        with open(os.path.join(self.d, rel), "w", encoding="utf-8", newline="\n") as f:
            f.write(text)
        self.git("add", "-A")
        self.git("commit", "-q", "-m", rel)
        return self.git("rev-parse", "HEAD")

    def verdict(self, rel, before, after):
        """(exit code, findings) for one flow changed from before to after."""
        base = self.commit(rel, before) if before is not None else self.commit("apps/mobile/qa/.keep", "")
        self.commit(rel, after)
        found = fw.check(self.d, base)
        return fw.main(["--root", self.d, "--base", base]), found


class Refused(Repo):
    def assert_refused(self, rel, after, words):
        code, found = self.verdict(rel, BASE, after)
        self.assertEqual(code, 1, found)
        self.assertTrue(any(words in f for f in found), found)
        self.assertTrue(all(f.startswith(rel + ":") for f in found), found)

    def test_a_deleted_check(self):
        self.assert_refused("apps/mobile/qa/uat-x.yaml", DROP, "fewer checks than main (3 -> 2)")

    def test_an_added_optional(self):
        self.assert_refused("apps/mobile/qa/uat-x.yaml", OPTIONAL, "check gains optional: true")

    def test_a_check_moved_under_when(self):
        self.assert_refused("apps/mobile/qa/uat-x.yaml", WHEN, "check moved under a when:")

    def test_widened_words(self):
        self.assert_refused("apps/mobile/qa/uat-x.yaml", WIDEN, "looked-for words widened to .*")

    def test_iphone_flows_too(self):
        for after, words in ((DROP, "fewer checks"), (OPTIONAL, "optional"), (WHEN, "when:"), (WIDEN, ".*")):
            with self.subTest(words=words):
                self.assert_refused(f".maestro/ios/uat-{len(after)}.yaml", after, words)

    def test_the_line_names_the_place(self):
        _, found = self.verdict("apps/mobile/qa/uat-x.yaml", BASE, WIDEN)
        self.assertEqual(found, ["apps/mobile/qa/uat-x.yaml:4: looked-for words widened to .*"])


class Passes(Repo):
    def test_a_weakening_with_its_reason(self):
        self.assertEqual(self.verdict("apps/mobile/qa/uat-x.yaml", BASE, WIDEN_WHY)[0], 0)

    def test_a_deleted_check_with_its_reason_where_it_stood(self):
        self.assertEqual(self.verdict("apps/mobile/qa/uat-x.yaml", BASE, DROP_WHY)[0], 0)

    def test_a_new_flow(self):
        self.assertEqual(self.verdict("apps/mobile/qa/uat-new.yaml", None, WIDEN)[0], 0)

    def test_a_check_moved_into_the_scroll_helper(self):
        self.assertEqual(self.verdict("apps/mobile/qa/uat-x.yaml", BASE, SEE)[0], 0)

    def test_a_flow_that_only_adds_checks(self):
        self.assertEqual(self.verdict("apps/mobile/qa/uat-x.yaml", BASE, MORE)[0], 0)

    def test_files_named_on_the_command_line(self):
        base = self.commit("apps/mobile/qa/uat-x.yaml", BASE)
        self.commit("apps/mobile/qa/uat-x.yaml", WIDEN)
        self.commit("apps/mobile/qa/uat-y.yaml", BASE)
        self.assertEqual(fw.main(["--root", self.d, "--base", base, "apps/mobile/qa/uat-y.yaml"]), 0)
        self.assertEqual(fw.main(["--root", self.d, "--base", base, "apps/mobile/qa/uat-x.yaml"]), 1)


if __name__ == "__main__":
    unittest.main()
