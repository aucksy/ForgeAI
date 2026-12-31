"""The phone test with its own small gym server (27 Dec 2026): scripts/ci/own_server.py and its wiring. Seconds, no network."""
import json
import re
import subprocess
import sys
import unittest
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))
import own_server as O  # noqa: E402
import phone_gate as G  # noqa: E402


def wf(name):
    return yaml.safe_load((ROOT / ".github/workflows" / name).read_text(encoding="utf-8"))


def step(job, name):
    return next(s for s in job["steps"] if s.get("name") == name)


def run(*args):
    return subprocess.run([sys.executable, str(HERE / "own_server.py"), *args], cwd=ROOT, capture_output=True, text=True)


class Parts(unittest.TestCase):
    def test_a_logo_part_is_left_out_loudly(self):
        r = run("split", "u704,br u1140")
        self.assertEqual((r.returncode, r.stdout.strip()), (0, "u704 u1140"))
        self.assertIn("NOT RUN HERE", r.stderr)
        self.assertIn("br", r.stderr)
        self.assertEqual(run("split", "u704").stderr, "")

    def test_a_named_logo_part_or_no_part_stops_the_run(self):
        self.assertEqual(run("named", "u704,u1140").returncode, 0)
        for bad in ("u704,u517", "uat", "uatc", ""):
            self.assertEqual(run("named", bad).returncode, 1, bad)

    def test_yes_only_when_every_part_can(self):
        for given, want in (("u704 u1140", "true"), ("u704 br", "false"), ("", "false")):
            self.assertEqual(run("yes", given).stdout.strip(), want, given)

    def test_the_live_only_parts_are_real_parts(self):
        import qa_shards
        # A part in the fence (ALONE_PARTS) is a real part too: u1405logo until its 2 clean runs.
        sh = (ROOT / "apps/mobile/qa/run-device-qa.sh").read_text(encoding="utf-8")
        alone = set(re.search(r'^ALONE_PARTS="([^"]*)"', sh, re.M).group(1).split())
        every = qa_shards.whole_round_parts() | {"uat"} | alone
        self.assertEqual([p for p in O.LIVE_ONLY if p not in every], [])


class App(unittest.TestCase):
    def test_the_real_app_json_gets_only_the_small_server(self):
        j = O.pointed(json.loads((ROOT / O.APP).read_text(encoding="utf-8")))
        ex = j["expo"]["extra"]
        self.assertEqual((ex["supabaseUrl"], ex["supabasePublishableKey"]), (O.URL, O.KEY))
        self.assertFalse(ex["supabaseProxyUrl"] or ex["supabaseProxyFallbackUrls"])
        live = json.loads((ROOT / O.APP).read_text(encoding="utf-8"))["expo"]["extra"]
        self.assertNotIn(live["supabaseUrl"], json.dumps(j))
        self.assertNotIn(live["supabasePublishableKey"], json.dumps(j))

    def test_plain_http_only_in_this_test_build(self):
        real = (ROOT / O.MANIFEST).read_text(encoding="utf-8")
        self.assertNotIn("usesCleartextTraffic", real)
        self.assertEqual(O.http_allowed(real).count('usesCleartextTraffic="true"'), 1)
        with self.assertRaises(ValueError):
            O.http_allowed(O.http_allowed(real))

    def test_no_release_workflow_uses_it(self):
        users = {p.name for p in (ROOT / ".github/workflows").glob("*.yml")
                 if "own_server" in p.read_text(encoding="utf-8") or "own-server" in p.read_text(encoding="utf-8")}
        self.assertEqual(users, {"qa-device.yml", "qa-tryout.yml", "ci.yml"})


class Wiring(unittest.TestCase):
    def setUp(self):
        self.dev = wf("qa-device.yml")

    def test_off_unless_asked(self):
        on = self.dev.get("on", self.dev.get(True))
        for way in ("workflow_dispatch", "workflow_call"):
            self.assertIs(on[way]["inputs"]["own_server"]["default"], False, way)

    def test_the_address_is_set_before_the_app_key(self):
        names = [s.get("name") for s in self.dev["jobs"]["build"]["steps"]]
        self.assertLess(names.index("Point the app to the small server"), names.index("App key"))

    def test_every_step_of_it_runs_only_with_the_switch(self):
        for job in self.dev["jobs"].values():
            for s in job["steps"]:
                if "own_server.py" in str(s.get("run")) or "own-server" in str(s.get("uses")):
                    self.assertIn("inputs.own_server", s["if"], s["name"])

    def test_the_live_marker_key_stays_away_from_the_small_server(self):
        self.assertEqual(self.dev["env"]["QA_GYM_KEY"], "${{ !inputs.own_server && secrets.QA_GYM_KEY || '' }}")

    def test_the_server_starts_after_the_checkout_and_before_the_phone(self):
        names = [s.get("name") for s in self.dev["jobs"]["device-qa"]["steps"]]
        at = names.index("Start the phone's own small server")
        self.assertLess(names.index("Checkout"), at)
        self.assertLess(at, names.index("Try-out copy"))

    def test_such_a_run_proves_nothing_to_the_release_gate(self):
        name = re.search(r"inputs\.own_server && '([^']*)'", self.dev["run-name"]).group(1)
        title = name.format("u704", "34", "owner", "", "")
        self.assertIsNone(G.run_kind(title))
        self.assertIsNone(G.partial_kind(title))
        # a mistaken start without `only` is a partial run too, never a whole round
        self.assertIn("|| inputs.own_server)", self.dev["run-name"])

    def test_the_starter_tells_it_from_a_normal_run(self):
        import qa_dispatch as D
        name = re.search(r"inputs\.own_server && '([^']*)'", self.dev["run-name"]).group(1)
        own = D.run_key(name.format("u704,u1140", "34", "owner", "", ""))
        self.assertEqual(own, D.want_key("u1140 u704", "owner", own=True))
        self.assertNotEqual(own, D.want_key("u1140 u704", "owner"))
        self.assertEqual(D.run_key("Device QA (partial u704, api 34, profile owner)"), D.want_key("u704", "owner"))

    def test_a_part_that_needs_it_never_starts_without_it(self):
        """30 Dec 2026: u1405real was started on the live server, where it always goes red."""
        import contextlib
        import io
        import qa_dispatch as D
        for only in ("u1405real", "u704,u1405real", "U1405REAL noaffected"):
            said = io.StringIO()
            with contextlib.redirect_stdout(said):  # no token and no network is needed: it stops before both
                self.assertEqual(D.main(["--ref", "lab/x", "--only", only]), 6, only)
            self.assertIn("--own-server", said.getvalue())
        self.assertEqual(D.needs_own_server("u704 br"), [])
        self.assertEqual(D.needs_own_server(""), [])

    def test_a_try_out_uses_it_in_all_three_calls_or_in_none(self):
        jobs = wf("qa-tryout.yml")["jobs"]
        want = "${{ needs.plan.outputs.own_server == 'true' }}"
        for j in ("android-app", "android-owner", "android-default"):
            self.assertEqual(jobs[j]["with"]["own_server"], want, j)
        for j in ("android-whole-owner", "android-whole-default"):
            self.assertNotIn("own_server", jobs[j]["with"], j)
        run_ = step(jobs["plan"], "Can the phones use their own small server?")["run"]
        self.assertIn('whole_android }}" = "true" ]; then own=false', run_)
        self.assertIn("|| echo br", run_)  # the list could not be read: the live server, as before

    def test_the_action_uses_the_database_job_pin(self):
        act = yaml.safe_load((ROOT / ".github/actions/own-server/action.yml").read_text(encoding="utf-8"))
        pin = next(s for s in act["runs"]["steps"] if "setup-cli" in str(s.get("uses")))
        ci = (ROOT / ".github/workflows/ci.yml").read_text(encoding="utf-8")
        self.assertIn(f"version: {pin['with']['version']}", ci)


if __name__ == "__main__":
    unittest.main()
