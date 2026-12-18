"""F406 part 1 (flaky-fence-honest-results, 16 Dec 2026): no iPhone flow uses a step the iPhone simulator ignores.

The simulator has no airplane mode a test can switch and no Back key, so such a step passes while testing nothing.
Also checks that ios.yml keeps its do-not-retry list.
F396 (R-1085, 18 Dec 2026, TF-116): a second check. Every forgeai:// or mettleup:// link an iPhone flow opens goes
through apps/mobile/qa/ios-sub-open-link.yaml, which waits up to 45 s for iOS's "Open in "MettleUp"?" question (it
came 17.6 s late on the big iPhone in run 49709860963, while the test had stopped looking after about 11 s). Seconds:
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


SUBFLOW = "apps/mobile/qa/ios-sub-open-link.yaml"
CUSTOM_LINK = [
    re.compile(r"^\s*-?\s*openLink:\s*[\"']?(forgeai|mettleup)://"),  # - openLink: "forgeai://..."
    re.compile(r"^\s*link:\s*[\"']?(forgeai|mettleup)://"),  # - openLink: / link: "mettleup://..."
]
LINK_MSG = "open custom links through ios-sub-open-link.yaml (it waits for the iPhone's \"Open\" question; TF-116)"


def link_problems(text, name):
    """['<file>:<line>: <message>'] for every custom-scheme link opened outside the subflow. Comments are not steps."""
    if name == SUBFLOW:
        return []
    out = []
    for n, line in enumerate(text.splitlines(), 1):
        if line.lstrip().startswith("#"):
            continue
        if any(rx.search(line) for rx in CUSTOM_LINK):
            out.append(f"{name}:{n}: {LINK_MSG}")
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

    def test_the_lint_catches_custom_links_in_both_forms(self):
        sample = ('appId: com.mettleup.app\n---\n- launchApp\n- openLink: "forgeai://j/AB12CD"\n'
                  '- openLink:\n    link: "mettleup://qa-plan"\n# - openLink: "forgeai://j/AB12CD" in a comment is fine\n'
                  '- openLink: "https://app.mettleup.fit/j/AB12CD"\n'
                  '- runFlow:\n    file: ios-sub-open-link.yaml\n    env:\n      LINK: "forgeai://j/AB12CD"\n')
        self.assertEqual(link_problems(sample, "sample.yaml"),
                         [f"sample.yaml:4: {LINK_MSG}", f"sample.yaml:6: {LINK_MSG}"])

    def test_the_subflow_file_itself_is_allowed(self):
        with open(os.path.join(ROOT, *SUBFLOW.split("/")), encoding="utf-8") as f:
            text = f.read()
        self.assertIn('- openLink: "${LINK}"', text)
        self.assertEqual(link_problems(text, SUBFLOW), [])
        self.assertEqual(link_problems('- openLink: "mettleup://x"\n', SUBFLOW), [])

    def test_todays_ios_flows_open_custom_links_through_the_subflow(self):
        bad = []
        for p in ios_flows():
            with open(p, encoding="utf-8") as f:
                bad += link_problems(f.read(), os.path.relpath(p, ROOT).replace(os.sep, "/"))
        self.assertEqual(bad, [], f"{len(bad)} custom-scheme links opened outside the subflow:\n" + "\n".join(bad))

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
