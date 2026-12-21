"""Maestro is pinned in one place (R-1099 12a A3.4, task 3.5). Seconds, no network.

Spec "Maestro is pinned and every run records its versions" (one version everywhere, a version bump). The only place
the Maestro version lives is .github/actions/install-maestro/action.yml; every workflow that runs Maestro installs it
through that action, so a bump is one edit and no run picks up a newer release by itself.
"""
import re
import unittest
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
WF = ROOT / ".github" / "workflows"
ACTION = ROOT / ".github" / "actions" / "install-maestro" / "action.yml"
USES = "./.github/actions/install-maestro"
SIX = ["ios.yml", "qa-conditions.yml", "qa-device.yml", "qa-journeys.yml", "store-shots.yml", "watch-lock.yml"]
# `maestro test ...`, `maestro --version`, `"$M" ...` is not counted; `$HOME/.maestro/...` is not a run of Maestro.
RUNS_MAESTRO = re.compile(r"(?m)^(?!\s*#).*?(?:^|[\s;&|(`\"'])maestro\s+[-a-z]")


def load(path):
    return yaml.safe_load(path.read_text(encoding="utf-8"))


def steps_of(wf):
    for job_id, job in (wf.get("jobs") or {}).items():
        yield job_id, job.get("steps") or []


SCRIPT = re.compile(r"(?:apps/mobile/qa|scripts/ci)/[\w./-]+\.sh")


def step_texts(s):
    """A step's run line, its emulator `with: script:`, and the text of every repo shell script they call (the Android
    workflows run Maestro inside apps/mobile/qa/*.sh or scripts/ci/*.sh through the emulator runner's script)."""
    texts = [str(s.get("run") or ""), str((s.get("with") or {}).get("script") or "")]
    for t in list(texts):
        for rel in SCRIPT.findall(t):
            p = ROOT / rel
            if p.is_file():
                texts.append(p.read_text(encoding="utf-8", errors="replace"))
    return texts


def runs_maestro(wf):
    return any(RUNS_MAESTRO.search(t) for _, steps in steps_of(wf) for s in steps for t in step_texts(s))


def uses_action(wf):
    return any(str(s.get("uses") or "") == USES for _, steps in steps_of(wf) for s in steps)


class Pins(unittest.TestCase):
    def test_no_workflow_installs_maestro_itself(self):
        bad = [p.name for p in sorted(WF.glob("*.yml")) if "get.maestro.mobile.dev" in p.read_text(encoding="utf-8")]
        self.assertEqual(bad, [], "these workflows install Maestro themselves; use " + USES)

    def test_every_workflow_that_runs_maestro_uses_the_action(self):
        running = {p.name for p in WF.glob("*.yml") if runs_maestro(load(p))}
        self.assertTrue(set(SIX) <= running, f"the run-line pattern missed some of {SIX}: found {sorted(running)}")
        missing = sorted(n for n in running if not uses_action(load(WF / n)))
        self.assertEqual(missing, [], "these workflows run Maestro without " + USES)

    def test_each_of_the_six_installs_after_its_checkout(self):
        for name in SIX:
            wf = load(WF / name)
            found = False
            for job_id, steps in steps_of(wf):
                idx = [i for i, s in enumerate(steps) if str(s.get("uses") or "") == USES]
                if not idx:
                    continue
                found = True
                co = [i for i, s in enumerate(steps) if str(s.get("uses") or "").startswith("actions/checkout@")]
                self.assertTrue(co and co[0] < idx[0], f"{name} job {job_id}: the action runs before checkout")
            self.assertTrue(found, f"{name} does not use {USES}")

    def test_the_action_holds_one_plain_pin(self):
        act = load(ACTION)
        default = str(act["inputs"]["version"]["default"])
        self.assertRegex(default, r"^\d+\.\d+\.\d+$")
        text = ACTION.read_text(encoding="utf-8")
        self.assertIn("get.maestro.mobile.dev", text)
        self.assertIn('MAESTRO_VERSION="${{ inputs.version }}"', text)
        self.assertIn("for i in 1 2 3", text)
        self.assertIn('echo "$HOME/.maestro/bin" >> "$GITHUB_PATH"', text)
        self.assertIn("MAESTRO_VERSION_USED=", text)
        self.assertEqual(act["runs"]["using"], "composite")

    def test_the_pin_is_the_one_task_5_1_proved(self):
        # Task 5.1 proved `maestro check-syntax` on 2.14.0 (probe run 50345143065); a bump is a change of its own.
        self.assertEqual(str(load(ACTION)["inputs"]["version"]["default"]), "2.14.0")

    def test_the_syntax_check_pin_matches_the_action(self):
        # flow_syntax.py runs `maestro check-syntax` only when the installed version equals its MAESTRO_PIN; a bump
        # in the action alone would silently switch the pre-push check to the Python engine.
        import sys
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        import flow_syntax
        self.assertEqual(flow_syntax.MAESTRO_PIN, str(load(ACTION)["inputs"]["version"]["default"]))

    def test_the_pattern_tells_a_run_from_a_path(self):
        self.assertTrue(RUNS_MAESTRO.search('maestro test qa/a.yaml'))
        self.assertTrue(RUNS_MAESTRO.search('x=$(maestro --version)'))
        self.assertFalse(RUNS_MAESTRO.search('find "$HOME/.maestro" -name x'))
        self.assertFalse(RUNS_MAESTRO.search('  # maestro test is run later'))


if __name__ == "__main__":
    unittest.main()
