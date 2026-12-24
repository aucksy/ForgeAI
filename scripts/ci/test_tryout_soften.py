"""The try-out softener (R-1099 12a A1.5, A1.6; tasks 1.8, 1.9, 1.16; F438 reds 2 to 6, TF-031, TF-088).

Each tried step is wrapped in an optional block in the COPY only, so one missed step no longer stops the flow; a
section starts again from its own screen; an untried flow's red never stops its part. Seconds, no network.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)

FIX = os.path.join(HERE, "tryout_fixtures", "f438a-pick-f1ea2111.yaml")
RESET = "- evalScript: ${output.tw = 0}"


def soften(text, **kw):
    import tryout_soften as S
    return S.soften_text(text, **kw)


def steps_of(text):
    return list(yaml.safe_load_all(text))[1]


def flow(*steps):
    return "appId: com.mettleup.app\n---\n" + "".join(s + "\n" for s in steps)


def wrappers(items):
    """The runFlow wrappers (label starts T<n> or '<file> T<n>') among a step list, recursively."""
    out = []
    for it in items or []:
        if isinstance(it, dict) and isinstance(it.get("runFlow"), dict):
            rf = it["runFlow"]
            if re.match(r"^(\S+\.yaml )?T\d+\b", str(rf.get("label", ""))):
                out.append(rf)
            out += wrappers(rf.get("commands"))
    return out


class TempRepo:
    """A folder laid out like the repo: apps/mobile/qa, .maestro/ios (and what a test puts there)."""

    def __init__(self, files):
        self.root = tempfile.mkdtemp()
        os.makedirs(os.path.join(self.root, "apps", "mobile", "qa"))
        os.makedirs(os.path.join(self.root, ".maestro", "ios"))
        for rel, body in files.items():
            p = os.path.join(self.root, rel)
            os.makedirs(os.path.dirname(p), exist_ok=True)
            with open(p, "w", encoding="utf-8", newline="\n") as f:
                f.write(body)
        self.out = os.path.join(self.root, "_out")

    def read(self, rel):
        with open(os.path.join(self.out, rel), encoding="utf-8") as f:
            return f.read()

    def close(self):
        shutil.rmtree(self.root, ignore_errors=True)


class Wrap(unittest.TestCase):
    """Task 1.8: the treatment table of design A1.5."""

    def test_three_steps_give_t1_to_t3_in_file_order(self):
        text, steps, _ = soften(flow("- launchApp", '- tapOn: "Start"', '- assertVisible: "Done"'))
        self.assertEqual([s["label"] for s in steps], ["T1 launchApp", 'T2 tapOn: "Start"', 'T3 assertVisible: "Done"'])
        self.assertEqual([s["line"] for s in steps], [3, 4, 5])
        got = steps_of(text)
        ws = wrappers(got)
        self.assertEqual(len(ws), 3)
        for w in ws:
            self.assertIs(w["optional"], True)
            self.assertEqual(w["when"], {True: "${(output.tw || 0) <= 3}"})  # YAML reads `true:` as True
        for n, w in enumerate(ws, 1):
            self.assertEqual(w["commands"][-1], {"evalScript": "${output.s_%d = 1}" % n})
        self.assertEqual(ws[1]["commands"][0], {"tapOn": "Start"})  # S unchanged and strict
        self.assertEqual(got[0], {"evalScript": "${output.s_1 = 0}"})

    def test_the_nine_line_block(self):
        text, _, _ = soften(flow('- tapOn: "Start"'))
        body = text.split("---\n", 1)[1]
        self.assertEqual(body.splitlines(), [
            "- evalScript: ${output.s_1 = 0}",
            "- runFlow:",
            "    when:",
            "      true: ${(output.tw || 0) <= 3}",
            '    label: "T1 tapOn: \\"Start\\""',
            "    optional: true",
            "    commands:",
            '      - tapOn: "Start"',
            "      - evalScript: ${output.s_1 = 1}",
            "- evalScript: ${output.tw = (1 - output.s_1) * ((output.tw || 0) + 1)}",
        ])

    def test_steps_still_running_never_count_as_misses(self):
        # F438 21 Dec 2026 (uatf194b, uatr401): 4 nested sub-flow levels, every step passing. Nest the copy's own
        # one-step block 5 deep, run its evalScript lines in order (all pass), and check the guard `tw <= 3` holds
        # at every level. The old count (+1 before each step, 0 after) reached 4 at level 5 and skipped real steps.
        import re as _re
        text, _, _ = soften(flow('- tapOn: "X"'))
        one = text.split("---\n", 1)[1].splitlines()
        nested = ['- tapOn: "X"']
        for d in range(5, 0, -1):
            outer = [ln.replace("s_1", f"s_{d}") for ln in one]
            i = outer.index('      - tapOn: "X"')
            outer[i:i + 1] = ["      " + ln for ln in nested]
            nested = outer
        out, checked = {}, 0
        for ln in nested:
            m = _re.search(r"evalScript: \$\{output\.(\w+) = (.+)\}$", ln)
            if m:
                expr = _re.sub(r"output\.(\w+)", r"out.get('\1', 0)", m.group(2)).replace("||", "or")
                out[m.group(1)] = eval(expr)
            if "true: ${(output.tw || 0) <= 3}" in ln:
                checked += 1
                self.assertLessEqual(out.get("tw", 0), 3, f"level {checked} would be skipped")
        self.assertEqual(checked, 5)
        self.assertEqual(out.get("tw"), 0)

    def test_the_first_step_runs_with_no_reset_before_it(self):
        # TF-209 (run 50838910829): with no section mark nothing sets output.tw before step 1, and undefined <= 3 is
        # false in the phone's script, so launchApp was skipped. Every condition must count an unset value as 0.
        import tryout_soften as S
        out, _, _ = S.soften_text("appId: x\n---\n- launchApp\n- tapOn: \"A\"\n")
        self.assertNotIn(S.RESET, out)
        conds = [ln.strip() for ln in out.split("\n") if ln.strip().startswith("true:")]
        self.assertEqual(conds, ["true: ${(output.tw || 0) <= 3}"] * 2)

    def test_an_optional_tap_stays_unwrapped(self):
        text, steps, _ = soften(flow("- tapOn:\n    text: Skip\n    optional: true", "- launchApp"))
        self.assertEqual([s["label"] for s in steps], ["T1 launchApp"])
        self.assertEqual(steps_of(text)[0], {"tapOn": {"text": "Skip", "optional": True}})

    def test_scripts_stay_strict(self):
        text, steps, _ = soften(flow("- evalScript: ${output.x = 1}", "- runScript: a.js", "- back"))
        self.assertEqual([s["label"] for s in steps], ["T1 back"])
        got = steps_of(text)
        self.assertEqual(got[0], {"evalScript": "${output.x = 1}"})
        self.assertEqual(got[1], {"runScript": "a.js"})

    def test_repeat_is_wrapped_whole(self):
        text, steps, _ = soften(flow("- repeat:\n    times: 2\n    commands:\n      - scroll"))
        self.assertEqual(len(steps), 1)
        self.assertTrue(steps[0]["label"].startswith("T1 repeat"))
        self.assertEqual(steps[0]["end_line"], 6)
        w = wrappers(steps_of(text))
        self.assertEqual(len(w), 1)
        self.assertEqual(w[0]["commands"][0], {"repeat": {"times": 2, "commands": ["scroll"]}})

    def test_own_label_stays_on_the_step(self):
        _, steps, _ = soften(flow('- tapOn:\n    text: "Go"\n    label: "the go button"'))
        self.assertEqual(steps[0]["label"], "T1 the go button")

    def test_f438_blocks_keep_their_when_and_their_steps_get_labels(self):
        with open(FIX, encoding="utf-8") as f:
            src = f.read()
        text, steps, _ = soften(src)
        got = steps_of(text)
        self.assertEqual(len(got), 3)
        whens = [g["runFlow"]["when"][True] for g in got]
        self.assertEqual(whens, ["${STEP == 'main'}", "${STEP == 'offline'}", "${STEP == 'look'}"])
        for g in got:
            self.assertNotIn("optional", g["runFlow"])
            self.assertTrue(wrappers(g["runFlow"]["commands"]))
        self.assertEqual(steps[0]["label"], "T1 runFlow: sub-back-to-tabs.yaml")
        self.assertEqual(steps[0]["line"], 38)
        self.assertEqual(steps[0]["when"], {"true": "${STEP == 'main'}"})
        self.assertEqual([s["label"] for s in steps], [f"T{i} " + s["label"].split(" ", 1)[1]
                                                       for i, s in enumerate(steps, 1)])

    def test_changed_steps_are_marked(self):
        _, steps, _ = soften(flow("- launchApp", '- tapOn: "Start"'), changed_lines=[4])
        self.assertEqual([s["changed"] for s in steps], [False, True])

    def test_a_sub_flow_label(self):
        _, steps, _ = soften(flow("- back"), label_prefix="sub-see.yaml ")
        self.assertEqual(steps[0]["label"], "sub-see.yaml T1 back")


class SubFlows(unittest.TestCase):
    """Task 1.8: a runFlow file is one wrapper; its file is softened only when new or changed (D3)."""

    def setUp(self):
        self.sub = flow('- assertVisible: "Inner"')
        self.repo = TempRepo({"apps/mobile/qa/uat-a.yaml": flow("- launchApp", "- runFlow: sub-x.yaml"),
                              "apps/mobile/qa/sub-x.yaml": self.sub})

    def tearDown(self):
        self.repo.close()

    def build(self, changed):
        import tryout_soften as S
        return S.build(["apps/mobile/qa/uat-a.yaml"], changed, self.repo.out, root=self.repo.root, link=False)

    def test_an_unchanged_sub_flow_is_one_wrapper_and_copied_unchanged(self):
        man = self.build(changed=["apps/mobile/qa/uat-a.yaml"])
        labels = [s["label"] for s in man["flows"]["apps/mobile/qa/uat-a.yaml"]["steps"]]
        self.assertEqual(labels, ["T1 launchApp", "T2 runFlow: sub-x.yaml"])
        self.assertEqual(self.repo.read("apps/mobile/qa/sub-x.yaml"), self.sub)
        self.assertNotIn("apps/mobile/qa/sub-x.yaml", man["flows"])

    def test_a_changed_sub_flow_is_softened_with_its_file_name(self):
        man = self.build(changed=["apps/mobile/qa/uat-a.yaml", "apps/mobile/qa/sub-x.yaml"])
        labels = [s["label"] for s in man["flows"]["apps/mobile/qa/sub-x.yaml"]["steps"]]
        self.assertEqual(labels, ['sub-x.yaml T1 assertVisible: "Inner"'])
        self.assertIn('label: "sub-x.yaml T1', self.repo.read("apps/mobile/qa/sub-x.yaml"))

    def test_a_missing_run_flow_file_stops_with_exit_3(self):
        import io
        import contextlib
        import tryout_soften as S
        os.remove(os.path.join(self.repo.root, "apps", "mobile", "qa", "sub-x.yaml"))
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            rc = S.main(["--flows", "apps/mobile/qa/uat-a.yaml", "--base", "", "--out", self.repo.out,
                         "--root", self.repo.root, "--no-link", "--manifest", os.path.join(self.repo.root, "m.json")])
        self.assertEqual(rc, 3)
        self.assertIn("not tried (the softener could not find apps/mobile/qa/sub-x.yaml)", out.getvalue())


def bash():
    b = shutil.which("bash")
    if not b or b.lower().endswith(r"system32\bash.exe"):
        return None
    return b


def func(text, name):
    m = re.search(r"^%s\(\) \{.*?^\}" % re.escape(name), text, re.S | re.M)
    return m.group(0)


class UntriedRedDoesNotStopThePart(unittest.TestCase):
    """Task 1.8 (g), decisions (9) and (11) A: an untried flow still runs, but its red never stops the part."""

    def run_part(self, runner, out):
        stubs = "\n".join([
            'log() { echo "$*" >> "$OUT/log.txt"; }',
            "free_maestro() { :; }",
            "adb() { :; }",
            'maestro() { case "$*" in *red.yaml*) return 1 ;; esac; echo "ran $*" >> "$OUT/ran.txt"; return 0; }',
        ])
        mine = re.search(r"^TRYOUT_FLOWS=.*$", runner, re.M)
        parts = [stubs, mine.group(0) if mine else ""]
        if "tryout_mine() {" in runner:
            parts.append(func(runner, "tryout_mine"))
        parts += [func(runner, "gate_flow"), func(runner, "uat_flow"),
                  "OUT=%s; QA_DIR=/q; UPART=ux; UPART_FLOWS=''; status=0" % out.replace("\\", "/"),
                  "gate_flow ux_b b-red.yaml", "gate_flow ux_a uat-a.yaml",
                  "uat_flow ux_c c-red.yaml", "uat_flow ux_d uat-d.yaml", 'echo "status=$status" >> "$OUT/log.txt"']
        script = os.path.join(out, "t.sh")
        with open(script, "w", encoding="utf-8", newline="\n") as f:
            f.write("\n".join(parts) + "\n")
        subprocess.run([bash(), script], check=False, capture_output=True)
        read = lambda n: open(os.path.join(out, n), encoding="utf-8").read() if os.path.exists(  # noqa: E731
            os.path.join(out, n)) else ""
        return read("log.txt"), read("ran.txt")

    @unittest.skipUnless(bash(), "needs bash")
    def test_the_named_flow_still_runs(self):
        import tryout_soften as S
        with open(os.path.join(ROOT, "apps", "mobile", "qa", "run-device-qa.sh"), encoding="utf-8") as f:
            real = f.read()
        repo = TempRepo({"apps/mobile/qa/run-device-qa.sh": real, "apps/mobile/qa/uat-a.yaml": flow("- back"),
                         "apps/mobile/qa/uat-d.yaml": flow("- back"), "apps/mobile/qa/b-red.yaml": flow("- back"),
                         "apps/mobile/qa/c-red.yaml": flow("- back")})
        try:
            S.build(["apps/mobile/qa/uat-a.yaml", "apps/mobile/qa/uat-d.yaml"], [], repo.out, root=repo.root,
                    link=False)
            copy = repo.read("apps/mobile/qa/run-device-qa.sh")
            log, ran = self.run_part(copy, repo.root)
            self.assertIn("try-out: red, not this branch's flow: b-red.yaml", log)
            self.assertIn("try-out: red, not this branch's flow: c-red.yaml", log)
            self.assertNotIn("already failed on this try", log)
            self.assertIn("uat-a.yaml", ran)
            self.assertIn("uat-d.yaml", ran)
            self.assertIn("status=0", log)
            # control: today's runner stops the part at the untried red
            os.remove(os.path.join(repo.root, "log.txt"))
            os.remove(os.path.join(repo.root, "ran.txt"))
            log, ran = self.run_part(real, repo.root)
            self.assertIn("already failed on this try", log)
            self.assertNotIn("uat-a.yaml", ran)
            # the repo's runner is unchanged
            with open(os.path.join(repo.root, "apps", "mobile", "qa", "run-device-qa.sh"), encoding="utf-8") as f:
                self.assertEqual(f.read(), real)
        finally:
            repo.close()


class Sections(unittest.TestCase):
    """Task 1.9 (design A1.6 test record)."""

    def test_f438_headers_and_splits(self):
        import tryout_soften as S
        with open(FIX, encoding="utf-8") as f:
            src = f.read()
        self.assertEqual(S.header_lines(src), [37, 142, 190, 239, 308, 352, 382, 406, 453, 510, 529, 717, 742, 831,
                                               911, 970, 1017, 1041, 1086])
        text, steps, sections = soften(src)
        self.assertEqual([s["line"] for s in sections], [37, 510, 1017])
        self.assertEqual(sections[1]["name"], "(i) the tab: the full card, no Up next")
        lines = text.splitlines()
        for s in sections:  # a reset right before the section's first step, at its indent
            i = next(n for n, ln in enumerate(lines) if ln.strip().startswith("# ---") and s["name"] in ln)
            self.assertEqual(lines[i + 1], "      " + RESET)
        t = next(x for x in steps if x["line"] == 511)
        self.assertEqual((t["section"], t["section_name"]), (2, "(i) the tab: the full card, no Up next"))

    def test_mark_lines(self):
        import tryout_soften as S
        for ok in ("# section: (i) the tab", "    # section: (i) the tab"):
            self.assertTrue(S.MARK.match(ok), ok)
        for no in ("#section: x", "# sections: x", '  - tapOn: "# section: x"'):
            self.assertFalse(S.MARK.match(no), no)

    def test_header_lines(self):
        import tryout_soften as S
        self.assertTrue(S.HEADER.match("# ---------- x"))
        for no in ("# --------- x", "# ----------", "# ---------- ", '  - assertVisible: "# ---------- x"'):
            self.assertFalse(S.HEADER.match(no), no)

    def test_a_header_before_another_step_does_not_split(self):
        _, _, sections = soften(flow("- launchApp", "# ---------- (b) not a start", '- tapOn: "A"'))
        self.assertEqual(len(sections), 1)

    def test_no_marks_is_one_section(self):
        text, steps, sections = soften(flow("- launchApp", "- back"))
        self.assertEqual(len(sections), 1)
        self.assertEqual({s["section"] for s in steps}, {1})

    def test_an_iphone_flow_with_a_section_mark(self):
        import tryout_soften as S
        repo = TempRepo({".maestro/ios/ios-x.yaml": flow("- launchApp", "# section: two", '- tapOn: "A"')})
        try:
            man = S.build([".maestro/ios/ios-x.yaml"], [], repo.out, root=repo.root, link=False)
            lines = repo.read(".maestro/ios/ios-x.yaml").splitlines()
            i = lines.index("# section: two")
            self.assertEqual(lines[i + 1], RESET)
            st = man["flows"][".maestro/ios/ios-x.yaml"]["steps"]
            self.assertEqual([(s["label"], s["section"], s["section_name"]) for s in st],
                             [("T1 launchApp", 1, "start"), ('T2 tapOn: "A"', 2, "two")])
        finally:
            repo.close()


class Manifest(unittest.TestCase):
    def test_manifest_keys(self):
        import tryout_soften as S
        repo = TempRepo({"apps/mobile/qa/uat-a.yaml": flow("- launchApp")})
        try:
            m = os.path.join(repo.root, "m.json")
            rc = S.main(["--flows", "apps/mobile/qa/uat-a.yaml", "--base", "", "--out", repo.out, "--root", repo.root,
                         "--no-link", "--manifest", m])
            self.assertEqual(rc, 0)
            got = json.load(open(m, encoding="utf-8"))
            self.assertEqual(got["tried"], ["apps/mobile/qa/uat-a.yaml"])
            st = got["flows"]["apps/mobile/qa/uat-a.yaml"]["steps"][0]
            self.assertEqual(set(st), {"label", "line", "end_line", "section", "section_name", "text", "changed",
                                       "when"})
            self.assertTrue(os.path.exists(os.path.join(repo.out, "tryout-manifest.json")))
        finally:
            repo.close()


class SamplesHosted(unittest.TestCase):
    """Task 1.16 (a): with lane_changed (the samples tried) the COPY's runner runs both Android samples in part uh."""

    LINES = "gate_flow tryoutgood tryout-samples/good.yaml || true\ngate_flow tryoutbad tryout-samples/bad.yaml || true\n"

    def test_the_copy_runs_the_samples_and_the_repo_runner_is_unchanged(self):
        import tryout_soften as S
        with open(os.path.join(ROOT, "apps", "mobile", "qa", "run-device-qa.sh"), encoding="utf-8") as f:
            real = f.read()
        samples = {"apps/mobile/qa/tryout-samples/good.yaml": flow("- launchApp"),
                   "apps/mobile/qa/tryout-samples/bad.yaml": flow("- launchApp")}
        repo = TempRepo({"apps/mobile/qa/run-device-qa.sh": real, **samples})
        try:
            S.build(sorted(samples), [], repo.out, root=repo.root, link=False)
            copy = repo.read("apps/mobile/qa/run-device-qa.sh")
            anchor = ("# UH: a past workout logged from Calendar and saved, edited and saved, deleted (uat-h.yaml).\n"
                      + self.LINES + "if qa_runs uh; then\n")
            self.assertEqual(copy.count(anchor), 1)
            with open(os.path.join(repo.root, "apps", "mobile", "qa", "run-device-qa.sh"), encoding="utf-8") as f:
                self.assertEqual(f.read(), real)
        finally:
            repo.close()
        # without the samples tried, the copy holds no sample line
        repo = TempRepo({"apps/mobile/qa/run-device-qa.sh": real, "apps/mobile/qa/uat-a.yaml": flow("- back")})
        try:
            S.build(["apps/mobile/qa/uat-a.yaml"], [], repo.out, root=repo.root, link=False)
            self.assertNotIn("tryout-samples/", repo.read("apps/mobile/qa/run-device-qa.sh"))
        finally:
            repo.close()

    def test_the_real_samples(self):
        good = os.path.join(ROOT, "apps", "mobile", "qa", "tryout-samples", "good.yaml")
        bad = os.path.join(ROOT, "apps", "mobile", "qa", "tryout-samples", "bad.yaml")
        for base in ("apps/mobile/qa/tryout-samples", ".maestro/ios/tryout-samples"):
            with open(os.path.join(ROOT, base, "good.yaml"), encoding="utf-8") as f:
                g = f.read()
            with open(os.path.join(ROOT, base, "bad.yaml"), encoding="utf-8") as f:
                b = f.read()
            self.assertEqual(list(yaml.safe_load_all(g))[0], {"appId": "com.mettleup.app"})
            self.assertEqual(steps_of(g), ["launchApp", {"assertNotVisible": "Tryout sample words the app never shows"}])
            self.assertEqual(steps_of(b), ["launchApp", {"assertVisible": "Tryout sample words the app never shows"},
                                           "launchApp", {"tapOn": {"id": "tryout-sample-no-such-id"}}])
            self.assertEqual(re.findall(r"^# section: (\w+)$", b, re.M), ["one", "two"])
            self.assertLess(b.index("# section: one"), b.index("- launchApp"))
        self.assertTrue(os.path.isfile(good) and os.path.isfile(bad))


if __name__ == "__main__":
    unittest.main()
