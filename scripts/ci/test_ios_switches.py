"""iPhone trial switches in one table (R-1099 12a A3.1, task 3.2). Seconds, no network.

Spec "Each phone's app key covers everything that builds that app" (a trial switch change rebuilds the iPhone app) and
"still works: the iPhone trial names (30 since R-1140)" (each trial's key keeps today's image part).
"""
import os
import re
import subprocess
import sys
import unittest
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
IOS = ROOT / ".github" / "workflows" / "ios.yml"
sys.path.insert(0, str(HERE))
import ios_switches as S  # noqa: E402

TABLE = "ios-r950:memberPlan ios-r1014:memberPlan ios-r1132:readFail ios-r1131-gym:memberPlan ios-r1131c:memberPlan ios-r1208-near:memberPlan"


def today_case(only: str) -> str:
    """What ios.yml's old line gave: case "${ONLY:-}" in *,ios-r950,*|*,ios-r1014,*) img="$img +memberPlan" ;; esac"""
    if ",ios-r1132," in only:  # R-1132, after the table: its own switch
        return " +readFail"
    # ios-r1131-gym and ios-r1131c (R-1131) came after that line; they need the same switch.
    return " +memberPlan" if any(f",{t}," in only for t in ("ios-r950", "ios-r1014", "ios-r1131-gym", "ios-r1131c", "ios-r1208-near")) else ""


def new_image_part(only: str) -> str:
    sw = S.switches(only, TABLE)
    return f" +{sw}" if sw else ""


class Switches(unittest.TestCase):
    def test_one_trial(self):
        self.assertEqual(S.switches("ios-r950", TABLE), "memberPlan")

    def test_both_trials_with_commas(self):
        self.assertEqual(S.switches(",ios-r950,ios-r1014,", TABLE), "memberPlan")

    def test_a_trial_with_no_switch_and_empty(self):
        self.assertEqual(S.switches("ios-r942", TABLE), "")
        self.assertEqual(S.switches("", TABLE), "")
        self.assertEqual(S.switches(" , ", TABLE), "")

    def test_two_switches_are_sorted_and_unique(self):
        self.assertEqual(S.switches("b a", "a:zeta b:alpha b:zeta"), "alpha,zeta")

    def test_the_script_prints_the_table_from_the_env(self):
        old = os.environ.get("TRIAL_SWITCHES")
        os.environ["TRIAL_SWITCHES"] = "x:one"
        try:
            self.assertEqual(S.switches("x"), "one")
        finally:
            if old is None:
                del os.environ["TRIAL_SWITCHES"]
            else:
                os.environ["TRIAL_SWITCHES"] = old

    def test_without_the_env_it_reads_the_table_in_ios_yml(self):
        old = os.environ.pop("TRIAL_SWITCHES", None)
        try:
            self.assertEqual(S.switches(",ios-r1014,"), "memberPlan")
        finally:
            if old is not None:
                os.environ["TRIAL_SWITCHES"] = old


class Workflow(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.text = IOS.read_text(encoding="utf-8")
        cls.wf = yaml.safe_load(cls.text)

    def test_the_table_is_the_top_level_env(self):
        self.assertEqual(self.wf["env"]["TRIAL_SWITCHES"], TABLE)

    def test_no_switch_name_outside_the_table(self):
        names = {pair.split(":", 1)[1] for pair in TABLE.split()}
        for n, line in enumerate(self.text.splitlines(), 1):
            s = line.strip()
            if not s or s.startswith("#") or s.startswith("TRIAL_SWITCHES:"):
                continue
            for name in names:
                self.assertNotRegex(line, r"(?<![\w.])" + re.escape(name) + r"(?![\w.])", f"ios.yml line {n}")

    def test_the_first_try_of_a_retried_flow_is_uploaded_apart(self):
        # 22 Dec 2026: "iphone-try1-", never "iphone-screens-": the merge and the labels must not read an old picture.
        self.assertIn("name: iphone-try1-${{ matrix.group }}\n          path: ${{ runner.temp }}/try1\n", self.text)

    def test_the_key_and_the_build_read_the_script(self):
        self.assertIn('sw=$(python3 scripts/ci/ios_switches.py "${ONLY:-}"); [ -n "$sw" ] && img="$img +$sw"',
                      self.text)
        self.assertIn('export TRIAL_SW="$(python3 scripts/ci/ios_switches.py "${ONLY:-}")"', self.text)
        self.assertIn("[s for s in os.environ.get('TRIAL_SW', '').split(',') if s]", self.text)

    def test_still_works_the_trial_names_keep_todays_image_part(self):
        m = re.search(r'TRIAL_NAMES="([^"]+)"', self.text)
        trials = m.group(1).split()
        self.assertEqual(len(trials), 31)  # R-1208 added ios-r1208-near (pictures, alone), R-1140 added ios-r1140
        for t in trials:
            self.assertEqual(new_image_part(f",{t},"), today_case(f",{t},"), t)
        self.assertEqual(new_image_part(""), today_case(""))


def broken_scripts(text):
    """The shell steps of a workflow that bash cannot read (TF-419: a join lost one "esac", and the run was red after 20 s)."""
    bad = []
    for name, job in yaml.safe_load(text)["jobs"].items():
        for step in job.get("steps") or []:
            if not step.get("run") or not (step.get("shell") or "bash").startswith(("bash", "sh")):
                continue
            script = re.sub(r"\$\{\{.*?\}\}", "X", step["run"], flags=re.S)
            out = subprocess.run(["bash", "-n"], input=script.encode(), capture_output=True)
            if out.returncode:
                bad.append(f"{name}: {step.get('name')}: {out.stderr.decode(errors='replace').strip()}")
    return bad


class EveryScriptOfAWorkflowCanBeRead(unittest.TestCase):
    def test_all_workflows(self):
        for f in sorted(IOS.parent.glob("*.yml")):
            self.assertEqual(broken_scripts(f.read_text(encoding="utf-8")), [], f.name)

    def test_a_lost_esac_is_found(self):
        text = IOS.read_text(encoding="utf-8")
        cut = re.sub(r'(ios-r1208-near runs alone [^\n]*\n) *esac\n', r"\1", text)
        self.assertNotEqual(cut, text)
        self.assertEqual(len(broken_scripts(cut)), 1)


if __name__ == "__main__":
    unittest.main()
