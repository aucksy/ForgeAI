"""Tests for changed_words_guard.py (R-1050). Each test-expects-old-words row of docs/qa/test-faults.jsonl is rebuilt
as a tiny fixture of the same shape, and the guard must catch it; negative checks and moved words must pass.

Run: python3 -m unittest discover -s scripts/ci -p 'test_changed_words_guard.py'
"""
from __future__ import annotations

import contextlib
import io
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


class ReviewHoles(unittest.TestCase):
    """G5 code review (13 Dec 2026): two shapes the first build missed."""

    def test_jsx_text_wrapped_onto_its_own_line_is_old_text(self):
        h = hits(["        <Text style={s.empty}>",
                  "          No workouts yet. Each one you finish shows here.",
                  "        </Text>"],
                 ["        <Text style={s.empty}>{t('empty')}</Text>"],
                 {"apps/mobile/qa/uat-history-empty.yaml": """
                     - assertVisible: "No workouts yet. Each one you finish shows here."
                  """},
                 "export const empty = 'Start a workout to see it here.';")
        self.assertEqual(len(h), 1, h)
        self.assertIn("uat-history-empty.yaml:2", h[0])

    def test_bare_text_reader_skips_code_lines(self):
        for code in ("import Foo from 'bar'", "export default Screen", "  label,", "case 'warmup':", "  ? a",
                     "Monthly", "  ...props"):
            self.assertFalse(G.is_bare_text(code.strip()), code)
        self.assertTrue(G.is_bare_text("No workouts yet. Each one you finish shows here."))

    def test_regex_check_whose_short_piece_is_still_in_the_app(self):
        # "Your first" and "workout" still appear in the app, but never together: the whole regex matches nothing
        # the app says now.
        app_now = ("export const gym = 'Your first gym is ready';\n" + "// filler\n" * 40
                   + "export const go = 'Start a workout';")
        h = hits(["  title: 'Your first ever workout',"], ["  title: 'Welcome back',"],
                 {"apps/mobile/qa/uat-first.yaml": '- assertVisible: "^Your first.*workout$"\n',
                  "apps/mobile/test/first.test.ts": "expect(title).toMatch(/Your first.*workout/);\n"},
                 app_now)
        self.assertEqual(len(h), 2, h)

    def test_regex_with_run_time_data_still_in_the_app_passes(self):
        # The name is filled in at run time; the rest of the regex is the app's words now (r950 renew-pay shape).
        h = hits(["  note: 'Check your bank or UPI app first. After Approve, save the payment on their member page.',"],
                 ["  note: `Renewed by ${name}: ${plan}. Check your bank or UPI app. If the money is there, tap Save "
                  "payment.`,"],
                 {"r950.spec.mjs": "await expect(card(page)).toContainText(/Renewed by Ramesh Sharma: .+\\. Check "
                                   "your bank or UPI app\\. If the money is there, tap Save payment\\./);\n"},
                 "note: `Renewed by ${name}: ${plan}. Check your bank or UPI app. If the money is there, tap Save "
                 "payment.`")
        self.assertEqual(h, [])

    def test_a_removed_screen_does_not_flag_one_word_or_a_number_still_used(self):
        # R-1099 F446: a whole welcome screen went. Its sentence held "target"; its example card said "60 kg × 7".
        # A regex check whose only piece of that text is ONE word the app still has, and a unit test of a computed
        # set line, are not stale. A two-word piece of the removed sentence still is (the case above).
        h = hits(["  body: 'Log every set. Our own engine gives each set a target, a little above',",
                  "  ex: '60 kg × 7',"],
                 [],
                 {"apps/mobile/qa/target.yaml": "- assertVisible: '^Target .*\\. Total of all sets: Previous .*'\n",
                  "apps/mobile/test/next.test.ts": "expect(line).toBe('60 kg × 7');\n",
                  "apps/mobile/qa/gone.yaml": "- assertVisible: 'Our own engine'\n"},
                 "export const t = 'Target'; // filler\nexport const s = 'Total of all sets';")
        self.assertEqual(len(h), 1, h)
        self.assertIn("gone.yaml", h[0])

    def test_regex_check_that_still_matches_the_app_passes(self):
        h = hits(["  title: 'Your first ever workout',"], ["  title: 'Your first proper workout',"],
                 {"apps/mobile/qa/uat-first.yaml": '- assertVisible: "^Your first.*workout$"\n'},
                 "export const t = 'Your first proper workout';")
        self.assertEqual(h, [])

    REMOVED = ["  saved: 'Saved in My routines. Start it from the Workout tab next time.',",
               "  ask: 'Do this again next time? Keep these exercises as a routine and start it in one tap.',"]

    def test_tiny_regex_piece_inside_a_removed_sentence_is_not_old_text(self):
        # F438 false alarm: ". Start" and "Next" are only tiny parts of the removed sentences; the rest of each
        # regex is built in Kotlin, which the guard does not read, so the whole-regex rescue cannot save them.
        h = hits(self.REMOVED, [],
                 {"apps/mobile/qa/uat-k1.yaml":
                      "- extendedWaitUntil:\n"
                      "    visible: 'Workout: .+\\. \\d+ exercises?\\. .+: previous .+ × \\d+ · next .+\\. Start'\n"
                      "- tapOn: 'Workout: .+\\. \\d+ exercises?\\. .+: previous .+ × \\d+ · next .+\\. Start'\n",
                  "apps/mobile/qa/uat-rel-4-workout.yaml":
                      "- assertVisible: 'Machine in use\\. (Previous .+\\. )?Next .+\\. Back in .*'\n"},
                 "export const other = 'Nothing about routines here';")
        self.assertEqual(h, [])

    def test_long_piece_of_a_removed_sentence_is_still_old_text(self):
        h = hits(self.REMOVED, [],
                 {"apps/mobile/qa/uat-save.yaml": "- assertVisible: 'Saved in My routines\\. .+'\n"},
                 "export const other = 'Nothing about routines here';")
        self.assertEqual(len(h), 1, h)
        self.assertIn("uat-save.yaml:1", h[0])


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

    def test_a_flow_regex_that_never_matched_the_old_text_passes(self):
        # R-1112 (F443 chat, 20 Dec 2026): the gym poster line "Know what you did last to beat it today." changed;
        # flows want ".*Total of all sets: ... to beat.*", which the app builds from two pieces kept in the reverse
        # order in its source. The flow never wanted the poster line (no "Total of all sets" in it): no hit.
        h = hits(['  line2: "Know what you did last to beat it today.",'],
                 ['  line2: "Your previous numbers show on every set, so you know what to beat.",'],
                 {"apps/mobile/qa/r957.yaml": "- extendedWaitUntil:\n    visible: '.*Total of all sets: "
                                              "[0-9,]+.(kg|lb|reps) to beat.*'\n"},
                 "export const T = `${total} to beat`;\n" + "x\n" * 300
                 + "/* \"Total of all sets: Previous 980 kg\" */ const BOX_TITLE = 'Total of all sets';")
        self.assertEqual(h, [])

    def test_a_flow_regex_that_matched_the_removed_text_still_fails(self):
        h = hits(['  title: "Total of all sets to beat",'], ['  title: "Sum of every set",'],
                 {"apps/mobile/qa/r958.yaml": "- assertVisible: '.*Total of all sets to beat.*'\n"},
                 "export const A = 'Sum of every set'; const B = 'to beat'; const C = 'Total of all sets';")
        self.assertEqual(len(h), 1, h)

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
        # quiet: the push check showed these sample lines ("note.test.ts ... Try a harder version") as if they were
        # the pusher's own stops (F444 pilot report 1, 21 Dec 2026)
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(G.main(["--base", self.base, "--root", str(self.d)]), 1)
        self.write("apps/mobile/test/note.test.ts", "expect(note).toBe('Add 5 s next time');\n")
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(G.main(["--base", self.base, "--root", str(self.d)]), 0)

    def panel_drops_sent(self, hq_says: str) -> int:
        """F687: the panel's one-by-one page no longer says "· sent on"; a test of HQ still wants it."""
        self.write("apps/dashboard/src/queue.tsx", "export const line = 'Paid by UPI · sent on 6 Nov';\n")
        self.write("apps/hq/public/logic.js", f"export const words = '{hq_says}';\n")
        self.write("apps/hq/test/logic.test.mjs", "assert.equal(words, 'Paid by UPI · sent on 6 Nov');\n")
        self.git("add", "-A")
        self.git("commit", "-qm", "both say it")
        base = self.git("rev-parse", "HEAD").strip()
        self.write("apps/dashboard/src/queue.tsx", "export const line = 'WhatsApp opened';\n")
        with contextlib.redirect_stdout(io.StringIO()):
            return G.main(["--base", base, "--root", str(self.d)])

    def test_a_word_that_hq_still_says_is_no_old_word(self):
        self.assertEqual(self.panel_drops_sent("Paid by UPI · sent on 6 Nov"), 0)

    def test_a_word_that_no_product_says_any_more_is_found(self):
        self.assertEqual(self.panel_drops_sent("Paid by UPI"), 1)


class ChangedRule(unittest.TestCase):
    """TF-193 (F444 CI run 50726204787): termsReask.ts shownFeatures changed; r917Build.test.ts still expected the
    old iPhone answer. No words changed, so only a check on the rule's callers could see it."""

    SRC = textwrap.dedent("""\
        export const REASK_WORDS = { a: 1 };

        export function shownFeatures(f: { os: string }) {
          return [f.os];
        }

        export function choiceToSave(x: number) {
          return x;
        }
        """)
    OLD_TEST = textwrap.dedent("""\
        import { describe, expect, it } from 'vitest';
        import { choiceToSave, shownFeatures } from '@/shop/termsReask';
        it('iPhone shows no news switch', () => {
          const shown = shownFeatures({ os: 'ios' });
          expect(choiceToSave(1)).toEqual(1);
        });
        """)

    def test_the_real_f444_case_is_found(self):
        # line 4 (inside shownFeatures) changed; the old test imports it and was not edited
        edits = {"apps/mobile/src/shop/termsReask.ts": G.changed_exports(self.SRC, G.changed_lines("@@ -4 +4 @@\n"))}
        self.assertEqual(edits["apps/mobile/src/shop/termsReask.ts"], {"shownFeatures"})
        hits = G.rule_hits(edits, {"apps/mobile/test/onboarding/r917Build.test.ts": self.OLD_TEST}, {})
        self.assertEqual(len(hits), 1)
        self.assertIn("r917Build.test.ts calls shownFeatures", hits[0])

    def test_a_test_edited_near_the_call_passes(self):
        edits = {"apps/mobile/src/shop/termsReask.ts": {"shownFeatures"}}
        t = {"apps/mobile/test/onboarding/r917Build.test.ts": self.OLD_TEST}
        self.assertEqual(G.rule_hits(edits, t, {"apps/mobile/test/onboarding/r917Build.test.ts": {5}}), [])

    def test_a_test_edited_only_far_away_still_counts(self):
        # a stacked change (1b) edited the same file 200 lines away: not an update for this rule
        edits = {"apps/mobile/src/shop/termsReask.ts": {"shownFeatures"}}
        t = {"apps/mobile/test/onboarding/r917Build.test.ts": self.OLD_TEST}
        self.assertEqual(len(G.rule_hits(edits, t, {"apps/mobile/test/onboarding/r917Build.test.ts": {200}})), 1)

    def test_unchanged_export_and_word_tables_are_not_rules(self):
        # a change only inside REASK_WORDS (an ALL_CAPS words table) or outside every export flags nothing
        self.assertEqual(G.changed_exports(self.SRC, G.changed_lines("@@ -1 +1 @@\n")), set())
        self.assertEqual(G.changed_exports(self.SRC, set()), set())

    def test_a_test_of_another_module_is_ignored(self):
        edits = {"apps/mobile/src/shop/termsReask.ts": {"shownFeatures"}}
        other = "import { shownFeatures } from '@/shop/otherThing';\nshownFeatures({});\n"
        self.assertEqual(G.rule_hits(edits, {"apps/mobile/test/x.test.ts": other}, {}), [])


class ChangedFile(unittest.TestCase):
    """TF-250 (23 Dec 2026): a text moved from one workflow to another; the old test read the old file only."""

    REL, CI = ".github/workflows/release-apk.yml", ".github/workflows/ci.yml"
    T = "apps/mobile/test/tracker/watchBridge.test.ts"
    OLD = """it('release-apk.yml runs them', () => {
  const rel = root('.github/workflows/release-apk.yml');
  const tests = rel.indexOf('the watch tests of today');
  expect(rel).not.toContain('continue-on-error: x');
"""

    def hits(self, test):
        return G.pin_hits({self.REL: "run: the watch tests of today\\ncontinue-on-error: x"},
                          {self.REL: "nothing", self.CI: "run: the watch tests of today"}, {self.T: test})

    def test_the_moved_text_is_found_before_the_push(self):
        got = self.hits(self.OLD)
        self.assertEqual(len(got), 1, got)
        self.assertIn(":3 looks for", got[0])

    def test_a_test_that_names_the_new_file_passes(self):
        self.assertEqual(self.hits(self.OLD + "root('.github/workflows/ci.yml')"), [])

    def test_a_test_that_imports_the_new_file_passes(self):   # f9f908bc3: the words moved to ./wellKnown.js
        got = G.pin_hits({"deploy/panel/worker.js": "the words that moved today"},
                         {"deploy/panel/worker.js": "", "deploy/panel/wellKnown.js": "the words that moved today"},
                         {"deploy/panel/a.test.js": "import x from './wellKnown.js'\nread('panel/worker.js')\n"
                                                    "expect(x).toContain('the words that moved today')"})
        self.assertEqual(got, [])

    def test_a_negative_check_over_two_lines_passes(self):
        self.assertEqual(self.hits(self.OLD.splitlines()[0] + "\nexpect(t).not.toContain(\n  'run: the watch tests of today',\n)"), [])

    def test_a_test_of_another_file_passes(self):
        self.assertEqual(self.hits(self.OLD.replace("release-apk.yml", "other.yml")), [])


class NewWordsAgainstNotThere(unittest.TestCase):
    """TF-551 (28 Dec 2026): R-1390 put the button "Mark as not collected, order 12" on a collected order. The old live
    journey said that a collected order has no button left (toHaveCount(0)). No word was removed, so only the NEW words
    can show it. The lines are the real ones."""

    PAGE = "apps/dashboard/src/crm/shop/ShopScreen.tsx"
    TEST = "apps/dashboard/e2e-live/xj-orders.live.mjs"
    ADDED = """--- a/ShopScreen.tsx
+++ b/ShopScreen.tsx
@@ -403,0 +404,3 @@
+          <Button full variant="ghost" onClick={onNotCollected} ariaLabel={`Mark as not collected, order ${order.orderNo}`}>
+            Mark as not collected
+          </Button>
"""
    NOW = """<Tab>Collected</Tab> `Mark ready, order ${n}` 'Money taken at the desk'
      ariaLabel={`Mark as not collected, order ${order.orderNo}`}"""
    OLD_TEST = """
      await openTab(page, 'Collected');
      await expect(page.getByText('Money taken at the desk')).toBeVisible();
      await expect(page.getByRole('button', { name: new RegExp(`order ${n}$`) })).toHaveCount(0);
    """

    def hits(self, test, added=None, edits=None, name=None, page=None, elsewhere=""):
        f = page or self.PAGE
        return G.new_word_hits({f: G.added_texts(added or self.ADDED)}, {f: self.NOW},
                               {name or self.TEST: textwrap.dedent(test)}, edits or {}, lambda _: elsewhere)

    def test_tf551_the_new_button_is_held_against_the_old_nothing_left_check(self):
        h = self.hits(self.OLD_TEST)
        self.assertEqual(len(h), 1, h)
        self.assertIn("xj-orders.live.mjs:4", h[0])
        self.assertIn("Mark as not collected, order ...", h[0])

    def test_the_repaired_test_passes(self):
        # the repair of 3ec0a3083: it waits for the new button, and counts one
        self.assertEqual(self.hits("""
          await openTab(page, 'Collected');
          await expect(page.getByRole('button', { name: `Mark as not collected, order ${n}` })).toBeVisible();
          await expect(page.getByRole('button', { name: new RegExp(`order ${n}$`) })).toHaveCount(1);
        """), [])

    def test_a_check_that_this_change_edited_passes(self):
        self.assertEqual(self.hits(self.OLD_TEST, edits={self.TEST: {4}}), [])

    def test_a_test_of_another_page_passes(self):
        self.assertEqual(self.hits("""
          await openTab(page, 'Members');
          await expect(page.getByRole('button', { name: new RegExp(`order ${n}$`) })).toHaveCount(0);
        """), [])

    def test_a_line_that_only_moved_is_not_new(self):
        moved = self.ADDED + "-  <Button ariaLabel={`Mark as not collected, order ${order.orderNo}`}>\n-  Mark as not collected\n"
        self.assertEqual(self.hits(self.OLD_TEST, added=moved), [])

    def test_other_ways_to_say_not_there(self):
        for line in ("expect(screen.queryByText('Mark as not collected')).toBeNull();",
                     "await expect(page.getByText('not collected')).toBeHidden();",
                     "await expect(page.getByLabel(/not collected, order \\d+/)).not.toBeVisible();"):
            t = f"openTab(page, 'Collected');\nexpect(a).toHaveText('Money taken at the desk');\n{line}\n"
            self.assertEqual(len(self.hits(t)), 1, line)

    def test_a_phone_flow_reads_the_whole_text(self):
        flow = """
          - tapOn: "Collected"
          - assertVisible: "Money taken at the desk"
          - assertNotVisible: "{0}"
        """
        app = {"name": "apps/mobile/qa/a.yaml", "page": "apps/mobile/src/app/orders.tsx"}
        self.assertEqual(len(self.hits(flow.format("Mark as not .*"), **app)), 1)
        self.assertEqual(self.hits(flow.format("not collected"), **app), [])

    # The trial on 125 real changes of December (29 Dec 2026): 59 of them gave an alarm, nearly all false. The 5 rules:

    def test_a_phone_flow_does_not_open_the_panel(self):
        flow = """
          - tapOn: "Collected"
          - assertVisible: "Money taken at the desk"
          - assertNotVisible: "Mark as not .*"
        """
        self.assertEqual(self.hits(flow, name="apps/mobile/qa/a.yaml"), [])
        self.assertEqual(self.hits(flow, name=".maestro/a.yaml"), [])
        self.assertEqual(len(self.hits(flow, name=".maestro/a.yaml", page="packages/ui/src/order.tsx")), 1)

    def test_a_text_list_that_is_no_screen_passes(self):
        for f in ("lang/hinglish.ts", "logic/whatsNew.ts", "logic/backupCoverage.ts"):
            self.assertEqual(self.hits(self.OLD_TEST, page="apps/dashboard/src/crm/" + f), [], f)

    def test_one_word_alone_must_be_the_whole_text(self):
        t = "openTab(page, 'Collected');\nexpect(a).toHaveText('Money taken at the desk');\n" \
            "await expect(page.getByText('Shop')).toHaveCount(0);\n"
        add = "+++ b/x.tsx\n@@ -1,0 +2 @@\n+          <Text>{0}</Text>\n"
        self.assertEqual(self.hits(t, added=add.format("Shop orders")), [])
        self.assertEqual(len(self.hits(t, added=add.format("Shop"))), 1)

    def test_a_part_of_a_long_sentence_passes(self):
        t = "openTab(page, 'Collected');\nexpect(a).toHaveText('Money taken at the desk');\n" \
            "await expect(page.getByText('not collected')).toHaveCount(0);\n"
        add = "+++ b/x.tsx\n@@ -1,0 +2 @@\n+          <Text>{0}</Text>\n"
        self.assertEqual(self.hits(t, added=add.format("The order is not collected. Call the member.")), [])
        self.assertEqual(len(self.hits(t, added=add.format("Mark as not collected"))), 1)
        flow = """
          - tapOn: "Collected"
          - assertVisible: "Money taken at the desk"
          - assertNotVisible: ".*Apple.*"
        """
        app = {"name": "apps/mobile/qa/a.yaml", "page": "apps/mobile/src/onboarding/signFirst.tsx"}
        self.assertEqual(self.hits(flow, added=add.format("You are signed in. Tap Continue with Apple."), **app), [])
        self.assertEqual(self.hits(flow, added=add.format("Continue with Apple"), **app), [])

    def test_a_text_the_product_already_has_in_another_place_passes(self):
        self.assertEqual(self.hits(self.OLD_TEST, elsewhere='<Row label="Mark as not collected, order 7" />'.lower()), [])
        self.assertEqual(len(self.hits(self.OLD_TEST, elsewhere='<Row label="Mark ready, order 7" />'.lower())), 1)


class FinishedWebPages(unittest.TestCase):
    """TF-611 (30 Dec 2026, run 52701644475): the page /app got a better sentence, and an old browser test still looked
    for the old one. The finished pages (public/*.html, public/*.js) were not read before the push."""

    OLD = ('<main><p class="note" data-hi="\u091c\u093f\u092e">If you go to a gym, its front desk can add you as a member '
           '<b>without the app</b>.</p><a href="/x">Get the app</a></main>')
    NEW = OLD.replace("If you go to a gym, its front desk can add you as a member <b>without the app</b>.",
                      "Do you go to a gym? Its front desk can add you, also <b>without the app</b>.")
    E2E = "apps/dashboard/e2e/r579-uat.spec.mjs"
    SEES = ("await expect(page.getByText('If you go to a gym, its front desk can add you as a member "
            "without the app.')).toBeVisible();\n")

    def hits(self, test, old=None, new=None, name=None, rest="", page="apps/dashboard/public/get-app.html"):
        old, new = old or self.OLD, new or self.NEW
        return G.page_hits({page: old}, {page: new}, {name or self.E2E: test}, lambda: G.pages_corpus({page: new}, rest))

    def test_the_real_case_is_found(self):
        got = self.hits(self.SEES)
        self.assertEqual(len(got), 1)
        self.assertIn(self.E2E + ":1", got[0])

    def test_the_repaired_test_and_a_not_there_check_pass(self):
        self.assertEqual(self.hits("await expect(page.getByText('Do you go to a gym?')).toBeVisible();\n"), [])
        self.assertEqual(self.hits(self.SEES.replace("toBeVisible()", "toHaveCount(0)")), [])

    def test_a_text_that_stays_or_moves_passes(self):
        self.assertEqual(self.hits("await expect(page.getByText('Get the app')).toBeVisible();\n"), [])
        self.assertEqual(self.hits("await expect(page.getByText('without the app')).toBeVisible();\n"), [])
        self.assertEqual(self.hits(self.SEES, rest="If you go to a gym, its front desk can add you as a member without the app."), [])
        self.assertEqual(self.hits(self.SEES, new="<div>\n  " + self.OLD.replace("<p ", "<p id='k' ") + "\n</div>"), [])

    def test_a_phone_app_test_does_not_open_a_web_page(self):
        self.assertEqual(self.hits(self.SEES, name="apps/mobile/test/a.test.ts"), [])

    def test_words_of_a_page_script_and_marks_in_the_text(self):
        old = "<p>Fish &amp; rice&nbsp;day</p><script>say('Your visit is saved now'); // Old remark stays out\n</script>"
        new = "<p>Rice day</p><script>say('We saved it');</script>"
        see = "await expect(page.getByText('{0}')).toBeVisible();\n"
        self.assertEqual(len(self.hits(see.format("Your visit is saved now"), old, new)), 1)
        self.assertEqual(len(self.hits(see.format("Fish & rice day"), old, new)), 1)
        self.assertEqual(self.hits(see.format("Old remark stays out"), old, new), [])
        hq = "apps/hq/public/logic.js"
        self.assertEqual(len(self.hits(see.format("Places are given one by one"), "const a = 'Places are given one by one';",
                                       "const a = 'One place each';", page=hq)), 1)

    def test_a_script_that_now_builds_the_same_text_from_parts_passes(self):
        """983d259fa (24 Dec 2026): the line of HQ was cut in two parts, and the page still said the same."""
        hq = "apps/hq/public/app.js"
        old = "const a = `${n} to do. Tap one to open it.`;"
        see = "await expect(page.locator('#main')).toContainText('1 thing to do. Tap one to open it.');\n"
        parts = "const a = `${n} to do.`; const b = open ? ' Tap one to open it.' : ' Tap one with an arrow to open it.';"
        self.assertEqual(self.hits(see, old, parts, page=hq), [])
        self.assertEqual(len(self.hits(see, old, "const a = `${n} to do.`; const b = ' Open one of them.';", page=hq)), 1)

    def test_a_page_with_the_sentences_in_a_new_order_is_found(self):
        """76c20cf82 (28 Dec 2026): the test wants the Apple line first; the page had it second for 12 minutes."""
        old = "<p>What changed: section 3 names Apple. Section 2 is shorter.</p>"
        new = "<p>What changed: section 2 is shorter. Section 3 names Apple.</p>"
        self.assertEqual(len(self.hits("expect(agreement).toMatch(/What changed: section 3 names Apple/);\n", old, new)), 1)


class TestsThatReadCodeAsText(unittest.TestCase):
    """The owner's yes of 29 Dec 2026: the number of tests that read the text of our code may only go down."""

    READER = "const src = readFileSync(join(root, 'src/app/add-exercise.tsx'), 'utf8');\nexpect(src).toContain('x');\n"
    CALLS = "import { note } from '@/note';\nexpect(note()).toBe('x');\n"
    A, B = "apps/mobile/test/a.test.ts", "apps/mobile/test/b.test.ts"

    def test_who_counts(self):
        self.assertTrue(G.reads_code_text(self.A, self.READER))
        self.assertTrue(G.reads_code_text(self.A, "import card from '../src/Card.tsx?raw';\nconst p = './Card.tsx?raw';"))
        self.assertFalse(G.reads_code_text(self.A, self.CALLS))
        self.assertFalse(G.reads_code_text(self.A, "readFileSync('docs/legal/privacy.md')\nimport x from './x.js'"))
        self.assertFalse(G.reads_code_text("apps/dashboard/e2e/a.spec.ts", self.READER))

    def test_one_more_reader_is_named(self):
        self.assertEqual(G.more_text_readers({}, {self.A: self.READER}), [self.A])
        self.assertEqual(G.more_text_readers({self.A: self.CALLS}, {self.A: self.READER}), [self.A])

    def test_one_in_and_one_out_passes(self):
        self.assertEqual(G.more_text_readers({self.A: self.READER}, {self.A: self.CALLS, self.B: self.READER}), [])
        self.assertEqual(G.more_text_readers({self.A: self.READER}, {self.B: self.READER}), [])  # a new name

    def test_an_edit_of_an_old_reader_passes(self):
        self.assertEqual(G.more_text_readers({self.A: self.READER}, {self.A: self.READER + "// more\n"}), [])

    def test_a_test_written_before_the_rule_may_land_once(self):
        old = sorted(G.WRITTEN_BEFORE)[0]
        self.assertEqual(G.more_text_readers({}, {old: self.READER}), [])
        self.assertEqual(G.more_text_readers({}, {old: self.READER, self.A: self.READER}), [self.A])


class ByHandReadsTheWholeBranch(unittest.TestCase):
    """TF-407 (25 Dec 2026): a ci.yml run started by hand on a branch read only its newest commit, so names that older
    commits hold ("Old tests read:") were missing and a green group went red."""

    def test_the_push_range_step_runs_for_a_run_by_hand(self):
        ci = (Path(__file__).resolve().parents[2] / ".github/workflows/ci.yml").read_text(encoding="utf-8")
        step = ci.split("- name: Push range (R-929)", 1)[1].split("run: |", 1)[0]
        self.assertIn("github.event_name == 'workflow_dispatch') && github.ref != 'refs/heads/main'", step)


if __name__ == "__main__":
    unittest.main()
