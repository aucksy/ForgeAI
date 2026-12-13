"""Tests for changed_words_guard.py (R-1050). Each test-expects-old-words row of docs/qa/test-faults.jsonl is rebuilt
as a tiny fixture of the same shape, and the guard must catch it; negative checks and moved words must pass.

Run: python3 -m unittest discover -s scripts/ci -p 'test_changed_words_guard.py'
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
import tempfile
import textwrap
import unittest
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import changed_words_guard as G  # noqa: E402


def diff(minus: list[str], plus: list[str] = ()) -> str:
    return "\n".join(["--- a/x.ts", "+++ b/x.ts", "@@ -1 +1 @@"] + ["-" + m for m in minus] + ["+" + p for p in plus])


def hits(minus, plus, tests, app_now):
    old, code = G.removed_old_text(diff(minus, plus))
    return G.stale_hits(old, code, {k: textwrap.dedent(v) for k, v in tests.items()}, G.norm(app_now))


class FaultRows(unittest.TestCase):
    def test_tf016_unit_test_wants_part_of_a_shortened_coach_note(self):
        # e8551c388 shortened the coach note; progression B2cap still wanted 'harder version'.
        h = hits(["  return `At the cap: 5 s more on each set, or try a harder version.`;"],
                 ["  return `At the cap: 5 s more on each set.`;"],
                 {"apps/mobile/test/tracker/progression.test.ts": """
                     it('B2cap at the cap', () => {
                       expect(capNote(row)).toContain('harder version');
                     });
                  """},
                 "export const capNote = () => `At the cap: 5 s more on each set.`;")
        self.assertEqual(len(h), 1, h)
        self.assertIn("progression.test.ts:3", h[0])
        self.assertIn("harder version", h[0])

    def test_tf028_source_reading_test_pins_a_removed_line_of_code(self):
        # The bottom-bar fix moved add-exercise off Math.max(insets.bottom, ...); a source-reading test pinned it.
        h = hits(["    paddingBottom: Math.max(insets.bottom, 12),"],
                 ["    paddingBottom: useScreenBottomInset(),"],
                 {"apps/mobile/test/r705NarrowWindow.test.ts": """
                     const src = readFileSync('src/app/add-exercise.tsx', 'utf8');
                     it('pinned bar clears the system bar', () => {
                       expect(src).toContain('Math.max(insets.bottom, 12)');
                     });
                  """},
                 "const pad = useScreenBottomInset();")
        self.assertEqual(len(h), 1, h)
        self.assertIn("Math.max(insets.bottom, 12)", h[0])

    def test_tf031_maestro_flow_looks_for_old_comparison_words(self):
        # u792b expected every workout to compare with flow 1's; 860f07470 compares with the one just before.
        h = hits(["  const line = 'Compared with your first workout';"],
                 ["  const line = 'Compared with your previous workout';"],
                 {"apps/mobile/qa/uat-r792-b.yaml": """
                     appId: com.forgeai.app
                     ---
                     - extendedWaitUntil:
                         visible: ".*Compared with your first workout.*"
                         timeout: 10000
                  """},
                 "const line = 'Compared with your previous workout';")
        self.assertEqual(len(h), 1, h)
        self.assertIn("uat-r792-b.yaml:5", h[0])

    def test_tf034_flow_waits_for_a_help_button_the_page_no_longer_has(self):
        h = hits(["      <HelpButton label=\"Send feedback about this screen\" />"], [],
                 {"apps/mobile/qa/uat-rel-r781-a-card.yaml": """
                     - assertVisible: "^Send feedback about this screen$"
                     - tapOn:
                         text: "^Send feedback about this screen$"
                  """},
                 "export function JoinPage() { return null; }")
        self.assertEqual(len(h), 2, h)

    def test_tf060_admin_journey_expects_old_offline_words(self):
        h = hits(["      setError(\"Couldn't send\");"],
                 ["      setError('We could not confirm this was sent. Try again.');"],
                 {"apps/dashboard/e2e/j30-help.spec.mjs": """
                     test('J30 help offline', async ({ page }) => {
                       await expect(page.getByText("Couldn't send")).toBeVisible();
                     });
                  """},
                 "setError('We could not confirm this was sent. Try again.');")
        self.assertEqual(len(h), 1, h)
        self.assertIn("j30-help.spec.mjs:3", h[0])

    def test_tf094_live_journey_waits_for_a_one_page_form_label(self):
        # Add member became step by step; the live journeys' own helper still waited for the one-page 'Full name'.
        h = hits(["        <Field label=\"Full name\" value={name} />"],
                 ["        <Step title=\"What is their mobile number?\" />"],
                 {"apps/dashboard/e2e-live/support.mjs": """
                     export async function addMember(page, name) {
                       await page.getByLabel('Full name').fill(name);
                     }
                  """},
                 "<Step title=\"What is their mobile number?\" />")
        self.assertEqual(len(h), 1, h)


class Allowed(unittest.TestCase):
    def test_negative_checks_of_old_words_pass(self):
        h = hits(["  const t = 'Send feedback about this screen';"], [],
                 {"a.yaml": """
                     - assertNotVisible: "Send feedback about this screen"
                     - extendedWaitUntil:
                         notVisible: "Send feedback about this screen"
                  """,
                  "b.test.ts": """
                     expect(screen.queryByText('Send feedback about this screen')).toBeNull();
                     expect(out).not.toContain('Send feedback about this screen');
                     await expect(page.getByText('Send feedback about this screen')).toHaveCount(0);
                  """},
                 "export {}")
        self.assertEqual(h, [])

    def test_words_that_only_moved_to_another_file_pass(self):
        h = hits(["  label: 'Monthly membership',"], [],
                 {"c.test.ts": "expect(plan.label).toBe('Monthly membership');\n"},
                 "// other file\nexport const L = 'Monthly membership';")
        self.assertEqual(h, [])

    def test_test_titles_and_short_or_identifier_strings_are_not_read(self):
        h = hits(["  if (kind === 'warmup') return 'Different person';", "  x = 'ok';", "  y = 'camelCaseKey';"], [],
                 {"d.test.ts": """
                     it('never a different person', () => {
                       expect(kind).toBe('warmup');
                       expect(a).toBe('ok');
                       expect(b).toBe('camelCaseKey');
                     });
                  """},
                 "export {}")
        self.assertEqual(h, [])

    def test_code_pins_need_a_test_that_reads_a_source_file(self):
        h = hits(["    paddingBottom: Math.max(insets.bottom, 12),"], [],
                 {"e.test.ts": "expect(styleText).toContain('Math.max(insets.bottom, 12)');\n"}, "export {}")
        self.assertEqual(h, [])


class CannotCatch(unittest.TestCase):
    @unittest.skip("TF-071, TF-081, TF-084 are not old WORDS: TF-071 and TF-084 (u198) are a blind Back after an "
                   "optional tap found nothing because the What's new list moved a link out of the last 3 updates "
                   "(navigation/layout; the link words still exist), and TF-081 is Add member turning step by step "
                   "while 'Full name' still exists on a later step (a changed form layout). A words guard cannot "
                   "see either; the flow and journey gates (flows_to_check --gate) and the whole runs cover them.")
    def test_layout_and_navigation_faults(self):
        pass


class EndToEnd(unittest.TestCase):
    """A real throw-away git repo: base commit, then the app's words change and the old test stays."""

    def setUp(self):
        self.d = Path(tempfile.mkdtemp(prefix="cwg-"))
        self.git("init", "-q")
        self.git("config", "user.email", "t@t")
        self.git("config", "user.name", "t")
        self.write("apps/mobile/src/note.ts", "export const note = 'Try a harder version next time';\n")
        self.write("apps/mobile/test/note.test.ts", "expect(note).toBe('Try a harder version next time');\n")
        self.git("add", "-A")
        self.git("commit", "-qm", "base")
        self.base = self.git("rev-parse", "HEAD").strip()

    def tearDown(self):
        shutil.rmtree(self.d, ignore_errors=True)

    def git(self, *a):
        return subprocess.run(["git", *a], cwd=self.d, capture_output=True, text=True, check=True).stdout

    def write(self, rel, text):
        p = self.d / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text, encoding="utf-8")

    def test_fails_until_the_test_is_updated_in_the_same_change(self):
        self.write("apps/mobile/src/note.ts", "export const note = 'Add 5 s next time';\n")
        self.assertEqual(G.main(["--base", self.base, "--root", str(self.d)]), 1)
        self.write("apps/mobile/test/note.test.ts", "expect(note).toBe('Add 5 s next time');\n")
        self.assertEqual(G.main(["--base", self.base, "--root", str(self.d)]), 0)


if __name__ == "__main__":
    unittest.main()
