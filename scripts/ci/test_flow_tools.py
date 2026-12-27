"""Tests for the phone-test scroll lint (flow_scroll_lint.py) and the "flows to check" list (flows_to_check.py),
12 Nov 2026. Seconds; no emulator, no network."""
import os
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import flow_scroll_lint as L  # noqa: E402
import flows_to_check as F  # noqa: E402

HAS_YAML = L.yaml is not None
WORDS = {"Share to an AI app", "Ask an AI", "Saving your workout", "Later"}
LOWER = {w.lower(): w for w in WORDS}

FLOW = """appId: com.mettleup.app
---
- assertVisible: "Share to an AI app"
- runFlow:
    file: sub-see.yaml
    env:
      FIND: "Ask an AI"
- assertVisible: "Ask an AI"
# in-view: the pop-up opens at the top
- assertVisible: "^Ask an AI$"
- extendedWaitUntil:
    visible: "Share to an AI app"
    timeout: 20000
- extendedWaitUntil:
    visible: "Saving your workout"
    timeout: 20000
- tapOn: "Ask an AI"
- assertVisible: "Later"
- assertVisible: "Not a word of the app"
"""


@unittest.skipUnless(HAS_YAML, "pyyaml is not installed")
class Lint(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.path = Path(self.dir.name) / "f.yaml"
        self.path.write_text(FLOW, encoding="utf-8", newline="\n")

    def tearDown(self):
        self.dir.cleanup()

    def found(self):
        return [(f.line, f.cmd, f.target) for f in L.flow_findings(self.path, WORDS, set(), LOWER, ["Later"])]

    def test_bare_checks_on_a_scrolling_page_are_found(self):
        self.assertEqual(self.found(), [
            (3, "assertVisible", "Share to an AI app"),
            (11, "extendedWaitUntil", "Share to an AI app"),
            (14, "extendedWaitUntil", "Saving your workout"),
            (17, "tapOn", "Ask an AI"),
        ])  # after the helper, the in-view mark, a pinned word and a word of no page: nothing

    def test_fix_puts_the_helper_in_and_keeps_what_each_check_proves(self):
        found = L.flow_findings(self.path, WORDS, set(), LOWER, ["Later"])
        self.assertEqual(L.fix_flow(self.path, found, ("assertVisible", "extendedWaitUntil")), 2)
        text = self.path.read_text(encoding="utf-8")
        # The assert became the helper (scroll only when not in view, then the same assert).
        self.assertTrue(text.startswith("appId: com.mettleup.app\n---\n- runFlow:\n    file: sub-see.yaml\n"
                                        "    env:\n      FIND: 'Share to an AI app'\n"))
        # A long wait keeps its wait, optional now, and the helper proves the thing is there after it.
        self.assertIn("    timeout: 20000\n    optional: true  # then sub-see\n- runFlow:\n    file: sub-see.yaml", text)
        # A message that goes away again ("Saving ...") stays a plain wait.
        self.assertIn('    visible: "Saving your workout"\n    timeout: 20000\n- tapOn', text)
        self.assertEqual([c for _, c, _ in self.found()], ["extendedWaitUntil", "tapOn"])
        self.assertEqual(L.fix_flow(self.path, L.flow_findings(self.path, WORDS, set(), LOWER, []), ("tapOn",)), 1)
        self.assertIn("      FIND: 'Ask an AI'\n- tapOn: \"Ask an AI\"", self.path.read_text(encoding="utf-8"))

    def test_r886_a_wait_made_optional_must_be_followed_by_its_helper(self):
        # R-886: the scroll fix makes a wait optional; dropping the helper after it would drop the check.
        self.path.write_text("appId: x\n---\n- extendedWaitUntil:\n    visible: \"Ask an AI\"\n    timeout: 20000\n"
                             "    optional: true  # then sub-see\n- tapOn: \"Later\"\n"
                             "- extendedWaitUntil:\n    visible: \"Ask an AI\"\n    timeout: 20000\n"
                             "    optional: true  # then sub-see\n- runFlow:\n    file: sub-see.yaml\n    env:\n"
                             "      FIND: \"Ask an AI\"\n"
                             "- extendedWaitUntil:\n    visible: \"Ask an AI\"\n    timeout: 3000\n    optional: true\n",
                             encoding="utf-8", newline="\n")
        got = self.found()
        self.assertEqual([(ln, t) for ln, _, t in got], [(3, "Ask an AI")])  # a plain soft wait is not a check
        self.assertTrue(got[0][1].startswith(L.GATED))

    def test_r886_in_view_needs_a_reason_and_ids_have_their_helper(self):
        self.path.write_text("appId: x\n---\n# in-view:\n- assertVisible: \"Ask an AI\"\n"
                             "# in-view: pinned\n- assertVisible: \"Ask an AI\"\n"
                             "# in-view: the pop-up opens at the top\n- assertVisible: \"Ask an AI\"\n"
                             "- runFlow:\n    file: sub-see-id.yaml\n    env:\n      FIND: \"ai-box\"\n"
                             "- assertVisible:\n    id: \"ai-box\"\n"
                             "- runFlow:\n    file: my-sub-see.yaml\n    env:\n      FIND: \"Ask an AI\"\n"
                             "- assertVisible: \"Ask an AI\"\n", encoding="utf-8", newline="\n")
        got = [(f.line, f.target) for f in L.flow_findings(self.path, WORDS, {"ai-box"}, LOWER, [])]
        self.assertEqual(got, [(4, "Ask an AI"), (6, "Ask an AI"), (19, "Ask an AI")])
        text = (L.QA / "sub-see-id.yaml").read_text(encoding="utf-8")
        self.assertTrue(text.rstrip().endswith('- assertVisible:\n    id: "${FIND}"'))
        self.assertNotIn("env:", text.split("---", 1)[1])

    def test_a_flow_that_does_not_parse_is_named(self):
        # Run 43205679411: one "\." in a double-quoted line failed a whole 73-minute piece ("Parsing Failed").
        bad = Path(self.dir.name) / "bad.yaml"
        bad.write_text('appId: x\n---\n- assertVisible: "^22\\.5 kg$"\n', encoding="utf-8", newline="\n")
        L.BROKEN.clear()
        self.assertEqual(L.flow_findings(bad, WORDS, set(), LOWER, []), [])
        self.assertIn("bad.yaml", L.BROKEN)
        self.assertTrue(L.BROKEN["bad.yaml"].startswith("line 3: "))
        L.flow_findings(self.path, WORDS, set(), LOWER, [])
        self.assertEqual(list(L.BROKEN), ["bad.yaml"])  # a good flow is never named
        L.BROKEN.clear()

    def test_the_helper_never_weakens_a_check(self):
        text = (L.QA / "sub-see.yaml").read_text(encoding="utf-8")
        self.assertTrue(text.rstrip().endswith('- assertVisible: "${FIND}"'))
        self.assertNotIn("notVisible", text.split("---", 1)[1])
        self.assertNotIn("env:", text.split("---", 1)[1])  # no default value (trap 22)

    def test_tf101_a_bare_tap_in_a_new_flow_fails(self):
        # TF-101 (R-1057, owner-phone run 49514249894): uat-rel-r1054-restore-dark.yaml as it was before b1081f501.
        # At 360 dp / font 1.3 "Other ways to start" sat below the fold and the bare tap found nothing. A bare tap
        # was a warning only, so CI let the new flow in; it now counts against the flow's own tap baseline.
        self.path.write_text("appId: com.mettleup.app\n---\n- takeScreenshot: rel-r1054-b-dark-02-phone-line\n"
                             "- tapOn:\n    id: \"sign-first-other-ways\"\n", encoding="utf-8", newline="\n")
        found = L.flow_findings(self.path, WORDS, {"sign-first-other-ways"}, LOWER, [])
        self.assertEqual([(f.line, f.cmd, f.target) for f in found], [(4, "tapOn", "sign-first-other-ways")])
        errs = L.ratchet_errors({"uat-new.yaml": found}, {})
        self.assertTrue(errs and "uat-new.yaml: 1 bare taps" in errs[0], errs)
        # An old flow keeps its counted taps (allowed, not raised); one more fails.
        self.assertEqual(L.ratchet_errors({"uat-old.yaml": found}, {"_taps": {"uat-old.yaml": 1}}), [])
        self.assertTrue(L.ratchet_errors({"uat-old.yaml": found + found}, {"_taps": {"uat-old.yaml": 1}}))
        # The fix (sub-find of the button right before the tap) passes.
        self.path.write_text("appId: x\n---\n- runFlow:\n    file: sub-see-id.yaml\n    env:\n"
                             "      FIND: \"sign-first-other-ways\"\n- tapOn:\n    id: \"sign-first-other-ways\"\n",
                             encoding="utf-8", newline="\n")
        self.assertEqual(L.flow_findings(self.path, WORDS, {"sign-first-other-ways"}, LOWER, []), [])

    def test_tf114_a_when_visible_on_a_scrolling_page_needs_a_look_first(self):
        # TF-114 (R-1059, run 49598722548): sub-join-quiet-form.yaml before 8564e52f0. On the owner phone the 18+
        # box sat under the screen, 'when: visible' was false, the tick was skipped and Join showed the 18+ error.
        words = WORDS | {"I'm 18 or older, and I agree to MettleUp's terms and privacy notice"}
        lower = {w.lower(): w for w in words}
        old = ("appId: com.mettleup.app\n---\n- runFlow:\n    when:\n      visible:\n"
               "        text: \"I'm 18 or older.*\"\n        checked: false\n    commands:\n"
               "      - tapOn: \"I'm 18 or older.*\"\n")
        self.path.write_text(old, encoding="utf-8", newline="\n")
        found = L.flow_findings(self.path, words, set(), lower, [])
        # One finding, on the condition (the tap inside it acts on what the condition just saw).
        self.assertEqual([(f.line, f.cmd, f.target) for f in found], [(3, "runFlow when visible", "I'm 18 or older.*")])
        self.assertTrue(L.ratchet_errors({"sub-join-new.yaml": found}, {}))
        # The fix: an optional look down for the box right before the condition.
        fixed = old.replace("---\n", "---\n- scrollUntilVisible:\n    element: \"I'm 18 or older.*\"\n"
                                     "    direction: DOWN\n    timeout: 8000\n    optional: true\n", 1)
        self.path.write_text(fixed, encoding="utf-8", newline="\n")
        self.assertEqual(L.flow_findings(self.path, words, set(), lower, []), [])
        # A pop-up that opens in view says so on purpose.
        self.path.write_text(old.replace("---\n", "---\n# in-view: the pop-up opens at the top\n", 1),
                             encoding="utf-8", newline="\n")
        self.assertEqual(L.flow_findings(self.path, words, set(), lower, []), [])

    def test_the_repo_passes_and_the_screens_file_is_current(self):
        self.assertEqual(L.main(["flow_scroll_lint.py"]), 0)


class Matching(unittest.TestCase):
    def test_core_and_loose_regexes(self):
        self.assertEqual(L.core("^Ask an AI$"), "Ask an AI")
        self.assertIsNone(L.core("Log a set|Finish"))
        self.assertTrue(L.too_loose("(?i).*(recent|files).*"))
        self.assertFalse(L.too_loose("(?i).*share to an ai app.*"))

    def test_route_of(self):
        self.assertEqual(F.route_of("apps/mobile/src/app/(tabs)/profile.tsx"), "profile")
        self.assertEqual(F.route_of("apps/mobile/src/app/settings/index.tsx"), "settings")
        self.assertIsNone(F.route_of("apps/mobile/src/app/workout/[id].tsx"))
        self.assertIsNone(F.route_of("apps/mobile/src/components/Thing.tsx"))

    def test_a_picture_part_starts_only_by_its_name(self):
        # R-1208: a changed word in the pictures' flow starts nothing; a shared sub-flow runs in another part of its own.
        pmap = {"u1208d-near.yaml": {"u1208d"}, "sub-finish.yaml": {"u1208d", "u439", "b"}, "o.yaml": {"b"}}
        self.assertEqual(F.pick_parts({"u1208d-near.yaml": []}, pmap), [])
        self.assertNotIn("u1208d", F.pick_parts({"u1208d-near.yaml": [], "sub-finish.yaml": []}, pmap))
        self.assertIn("u1208d", F.part_map()["u1208d-near.yaml"])

    def test_the_iphone_picture_trial_starts_only_by_its_name(self):
        # R-1208: not by a change of its own flow, and not by a change of a step that other trials run too.
        self.assertEqual(F.ios_list({"ios-r1208-near.yaml": [], "ios-sub-near-open.yaml": []}), [])
        got = F.ios_list({"ios-sub-r858-add.yaml": []})
        self.assertIn("ios-share-r858", got)
        self.assertNotIn("ios-r1208-near", got)

    def test_a_chain_part_pulls_the_parts_it_leans_on(self):
        pmap = {"x.yaml": {"j"}, "y.yaml": {"u401", "uat"}, "z.yaml": {"d"}}
        got = F.pick_parts({"x.yaml": [], "y.yaml": [], "z.yaml": []}, pmap)
        self.assertEqual(set(got), set(F.CHAIN[: F.CHAIN.index("j") + 1]) | {"u401"})

    def test_a_landing_never_starts_the_uload_films(self):
        # R-1287: a word of UpNextCard.tsx stands in uload-c-open.yaml, so a landing planned 45 minutes of films.
        pmap = {"film.yaml": {"uload"}, "both.yaml": {"uload", "uat", "u9"}, "own.yaml": {"u1051"}}
        hits = {"film.yaml": [], "both.yaml": [], "own.yaml": []}
        self.assertEqual(set(F.landing_parts(hits, pmap)), {"u9", "u1051"})  # the other parts as before
        self.assertEqual(F.landing_parts({"film.yaml": []}, pmap), [])
        self.assertIn("uload", F.pick_parts({"film.yaml": []}, pmap))  # a try-out round of the flow itself still runs it
        self.assertEqual(F.ios_trial_name("ios-uload.yaml"), "ios-uload")
        self.assertEqual(F.ios_list({"ios-uload.yaml": [], "ios-r951-active.yaml": []}), ["ios-r951"])
        self.assertNotIn("ios-uload", F.ios_list({"ios-sub-join-gym.yaml": []}))  # a shared step it runs
        rep = F.report("", "", ["apps/mobile/qa/uload-c-open.yaml"])
        self.assertIn("uload-c-open.yaml", rep["flows"])
        self.assertNotIn("uload", rep["parts"])

    def test_the_runner_brings_in_the_same_chain(self):
        # Run 43562670140 (only=r,u199): part R alone had no Jaipur folder. run-device-qa.sh now adds the
        # chain parts a named part leans on, from its own copy of these two lists: they must stay the same.
        import re
        text = (F.QA / "run-device-qa.sh").read_text(encoding="utf-8")
        chain = re.search(r'^QA_CHAIN="([^"]*)"', text, re.M)
        alone = re.search(r'^QA_ALONE="([^"]*)"', text, re.M)
        self.assertIsNotNone(chain)
        self.assertIsNotNone(alone)
        self.assertEqual(chain.group(1).split(), F.CHAIN)
        self.assertEqual(set(alone.group(1).split()), F.ALONE)

    def test_a_changed_sub_flow_reaches_every_flow_that_runs_it(self):
        reached = F.flows_reached(["apps/mobile/qa/sub-see.yaml", "apps/mobile/qa/scrollable-screens.yaml"])
        self.assertEqual(reached.get("sub-see.yaml"), "changed itself")
        self.assertGreater(len(reached), 50)
        self.assertNotIn("scrollable-screens.yaml", reached)
        self.assertTrue(all(w == "changed itself" or w == "runs the changed sub-flow sub-see.yaml"
                            for w in reached.values()))

    def test_every_part_the_runner_names_is_a_real_part(self):
        known = set(F.expected_order()) | {"uat"}
        parts = {p for ps in F.part_map().values() for p in ps}
        self.assertEqual(sorted(parts - known), [])


R883_APP = "return `Paused at ${clockTime(pausedAt, now, use24Hour)}: no sets for an hour. Tick a set to carry on, or finish the workout.`;"
R883_OLD_FLOW = """appId: com.mettleup.app
---
- extendedWaitUntil:
    visible: 'Paused at .*: no sets for an hour\\. Tick a set to carry on, or finish the workout\\.'
    timeout: 150000
"""


@unittest.skipUnless(HAS_YAML, "pyyaml is not installed")
class R883TemplateLines(unittest.TestCase):
    """R-895 gate 3 for R-883: the lint never saw the bare wait on 'Paused at .*: ...' (0.81.0 tag run 47228675128)
    because the app builds that line from a template; it must see it now."""

    def test_the_old_uat_a2_wait_is_found(self):
        words = L.words_in(R883_APP) | L.templates_in(R883_APP)
        lower = {w.lower(): w for w in words}
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "old-uat-a2.yaml"
            p.write_text(R883_OLD_FLOW, encoding="utf-8", newline="\n")
            found = [(f.line, f.cmd) for f in L.flow_findings(p, words, set(), lower, [])]
            self.assertEqual(found, [(3, "extendedWaitUntil")])
            # Without the template line (the lint before R-895) it was missed: the old blind spot, pinned.
            pieces = L.words_in(R883_APP)
            self.assertEqual(L.flow_findings(p, pieces, set(), {w.lower(): w for w in pieces}, []), [])

    def test_template_lines_skip_code(self):
        self.assertEqual(L.templates_in("const k = `${a}-${b}`; const u = `x=${y}`;"), set())


@unittest.skipUnless(HAS_YAML, "pyyaml is not installed")
class R946JoinNameCentre(unittest.TestCase):
    """iPhone run 48300780656: the join page fits on one tall iPhone screen, so the centring scroll UP to
    'Joining as' can never centre the row and failed the whole join. It must be optional (Android still centres)."""

    def test_centring_scroll_is_optional(self):
        flow = L.QA / "sub-join-name-box.yaml"
        docs = list(L.yaml.safe_load_all(flow.read_text(encoding="utf-8")))
        found = []
        for step in docs[-1]:
            for c in (step.get("runFlow") or {}).get("commands") or []:
                s = c.get("scrollUntilVisible") if isinstance(c, dict) else None
                if s and s.get("direction") == "UP" and s.get("centerElement"):
                    found.append(s)
        self.assertEqual(len(found), 1)
        self.assertIs(found[0].get("optional"), True)

TF166_OLD_FLOW = """appId: com.mettleup.app
---
# 5ba74431e uat-1a-signup.yaml lines 257-260: the fresh start waits for the Gym tab or the sign-in ask.
- extendedWaitUntil:
    visible: "^Gym$|^Not now$"
    timeout: 45000
"""


@unittest.skipUnless(HAS_YAML, "pyyaml is not installed")
class RealBareWaits(unittest.TestCase):
    """Fault-log locks TF-166 and TF-167 (R-1099, 21 Dec 2026): runs 50488458132 (5ba74431e) and 50489333267
    (c54b57ad7) went red on old line 258 of uat-1a-signup.yaml, a bare wait for "^Gym$|^Not now$". Today's scroll
    lint, with the repo's own screens file, flags it."""

    def test_the_old_1a_signup_wait_is_flagged(self):
        conf = L.load_screens_file()
        words, ids = L.scrolling_words(conf)
        lower = {w.lower(): w for w in words}
        pinned = [str(p) for p in conf.get("pinned") or []]
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "uat-1a-signup.yaml"
            p.write_text(TF166_OLD_FLOW, encoding="utf-8", newline="\n")
            found = [(f.line, f.cmd, f.target) for f in L.flow_findings(p, words, ids, lower, pinned)]
        self.assertEqual(found, [(4, "extendedWaitUntil", "^Gym$|^Not now$")])


if __name__ == "__main__":
    unittest.main()
