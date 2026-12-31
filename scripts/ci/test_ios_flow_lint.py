"""F406 part 1 (flaky-fence-honest-results, 16 Dec 2026): no iPhone flow uses a step the iPhone simulator ignores.

The simulator has no airplane mode a test can switch and no Back key, so such a step passes while testing nothing.
Also checks that ios.yml keeps its do-not-retry list. Seconds:
    python3 -m unittest discover -s scripts/ci -p 'test_ios_flow_lint.py'
"""
import glob
import os
import re
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))

BAD = [
    ("setAirplaneMode", re.compile(r"\bsetAirplaneMode\b", re.I)),
    ("toggleAirplaneMode", re.compile(r"\btoggleAirplaneMode\b", re.I)),
    ("- back", re.compile(r"^\s*-\s*back\s*$", re.I)),
    ("pressKey: back", re.compile(r"\bpressKey\s*:\s*[\"']?back\b", re.I)),
]


def problems(text, name):
    """['<file>:<line>: <step>'] for every step the iPhone simulator ignores. Comments are not steps."""
    out = []
    for n, line in enumerate(text.splitlines(), 1):
        if line.lstrip().startswith("#"):
            continue
        code = re.split(r"\s#", line, maxsplit=1)[0]
        for step, rx in BAD:
            if rx.search(code):
                out.append(f"{name}:{n}: {step}")
    return out


def ios_flows():
    return sorted(glob.glob(os.path.join(ROOT, "apps", "mobile", "qa", "ios-*.yaml"))
                  + glob.glob(os.path.join(ROOT, ".maestro", "ios", "*.yaml")))


class IosFlowSteps(unittest.TestCase):
    def test_sample_bad_flow_fails(self):
        sample = "appId: com.mettleup.app\n---\n- launchApp\n- setAirplaneMode: enabled\n- Back\n" \
                 "- pressKey: Back\n- toggleAirplaneMode\n# - back in a comment is fine\n"
        found = problems(sample, "sample.yaml")
        self.assertEqual(found, ["sample.yaml:4: setAirplaneMode", "sample.yaml:5: - back",
                                 "sample.yaml:6: pressKey: back", "sample.yaml:7: toggleAirplaneMode"])

    def test_todays_ios_flows_pass(self):
        files = ios_flows()
        self.assertTrue(files, "no iPhone flow files found")
        bad = []
        for p in files:
            with open(p, encoding="utf-8") as f:
                bad += problems(f.read(), os.path.relpath(p, ROOT).replace(os.sep, "/"))
        self.assertEqual(bad, [], "iPhone flows use steps the iPhone simulator ignores (they test nothing there):\n"
                         + "\n".join(bad))

    def test_a_late_open_question_is_answered_by_the_shared_steps(self):
        # TF-459: iOS asks "Open in MettleUp?" up to 25 s after a link on a slow Mac. One look or one tap comes too early,
        # and the question then stands over the app. So a flow that opens a link calls ios-sub-open-prompt(-id, -quiet).yaml,
        # or answers in a loop of its own.
        bad = []
        for p in ios_flows():
            name = os.path.basename(p)
            with open(p, encoding="utf-8") as f:
                lines = f.read().split("\n")
            if name.startswith("ios-sub-open-prompt") or not any("openLink:" in l for l in lines):
                continue
            bad += ["%s:%d" % (name, i + 1) for i, l in enumerate(lines)
                    if '"^Open$"' in l and not any("repeat:" in x for x in lines[max(0, i - 10):i])]
        self.assertEqual(bad, [], "a link's question is looked for one time only: use ios-sub-open-prompt.yaml")

    def test_a_flow_that_joins_a_test_gym_names_its_code(self):
        # TF-662: a try-out on the iPhone makes the online test gym only when the flow itself holds ${CODE} (ios.yml, step
        # tryout_run). A flow that calls the shared join without it opened forgeai://j/undefined: "We couldn't find this gym".
        bad = []
        for p in ios_flows():
            with open(p, encoding="utf-8") as f:
                steps = [l for l in f.read().split("\n") if not l.lstrip().startswith("#")]
            if any("ios-sub-join-gym.yaml" in l for l in steps) and not any("${CODE}" in l for l in steps):
                bad.append(os.path.basename(p))
        self.assertEqual(bad, [], 'give the join its gym: env: CODE: "${CODE}" under file: ios-sub-join-gym.yaml')

    def test_a_typed_phone_number_is_read_back(self):
        # TF-453: a slow Mac can lose the number; every iPhone flow that types one reads the box and types ONE more time.
        types = re.compile(r'(?:find-gym-phone|join-quiet-phone|welcome-phone-number|Your mobile number)"\n(?:    index: 1\n)?'
                           r'(?:- eraseText: \d+\n)?- inputText: ("[^"]+")\n((?:#.*\n)*)(.*(?:\n .*)*)')
        found, bad = 0, []
        for p in ios_flows():
            with open(p, encoding="utf-8") as f:
                text = f.read()
            for m in types.finditer(text):
                found += 1
                if not ("step-ios-number-typed.yaml" in m[3] and "TYPED: " + m[1] in m[3]) \
                        and not m[3].startswith("- copyTextFrom:"):
                    bad.append("%s types %s and never looks if it is in the box" % (os.path.basename(p), m[1]))
        self.assertEqual(bad, [])
        self.assertGreaterEqual(found, 10)
        with open(os.path.join(ROOT, "apps", "mobile", "qa", "step-ios-number-typed.yaml"), encoding="utf-8") as f:
            step = f.read()
        for part in ("- copyTextFrom:", "String(maestro.copiedText) != String(TYPED)", 'text: "^${TYPED}$"'):
            self.assertIn(part, step)
        self.assertEqual(step.count("- inputText:"), 1)

    def test_ios_yml_keeps_the_do_not_retry_list(self):
        with open(os.path.join(ROOT, ".github", "workflows", "ios.yml"), encoding="utf-8") as f:
            text = f.read()
        m = re.search(r"^\s*IOS_NO_RETRY:\s*\"([^\"]*)\"", text, re.M)
        self.assertIsNotNone(m, "ios.yml has no IOS_NO_RETRY line")
        pats = m.group(1).split()
        for p in ("ios-r866-verify", "r878-camera-b", "*verify*", "*plus*", "*sell*", "ios-rest-alert*"):
            self.assertIn(p, pats)

    def test_the_share_step_has_45_minutes(self):
        with open(os.path.join(ROOT, ".github", "workflows", "ios.yml"), encoding="utf-8") as f:
            text = f.read()
        # machine-wait (F406 change 10): 1.4 x the slowest finished share step (31.4 min over 36 runs since
        # 18 Nov 2026), rounded up; 32 minutes stopped it 3 times in a month (the 3rd: run 50012009862 on 17 Dec)
        i = text.index("\n      - name: Share picture on iPhone (Maestro, R-858)\n")
        j = text.index("\n      - name: ", i + 1)
        self.assertIn("\n        timeout-minutes: 45\n", text[i:j])
        self.assertIn('rm -f "$RUNNER_TEMP/r858-clock-ahead"', text[i:j])

    def test_the_clock_goes_back_after_the_share_step(self):
        with open(os.path.join(ROOT, ".github", "workflows", "ios.yml"), encoding="utf-8") as f:
            text = f.read()
        i = text.index("\n      - name: Share picture on iPhone (Maestro, R-858)\n")
        j = text.index("\n      - name: ", i + 1)
        self.assertTrue(text.startswith("\n      - name: Put the Mac clock back after the share step (R-858)\n", j))
        k = text.find("\n      - name: ", j + 1)
        clock = text[j:k if k > 0 else len(text)]
        for want in ("if: always() && steps.share_r858.outcome != 'skipped'", "continue-on-error: true",
                     "timeout-minutes: 2", 'if [ -f "$RUNNER_TEMP/r858-clock-ahead" ]', "-v-1d"):
            self.assertIn(want, clock)
        ahead = [ln for ln in text.splitlines() if "-v+1d" in ln]
        self.assertTrue(ahead)
        for ln in ahead:  # family fix: every clock-ahead line leaves the marker
            self.assertIn('&& touch "$RUNNER_TEMP/r858-clock-ahead"', ln)


if __name__ == "__main__":
    unittest.main()
