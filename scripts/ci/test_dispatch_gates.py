"""The dispatcher's try-out gates, Android (R-1099 12a A4.2, A4.8; task 4.5): qa_dispatch.py refuses a shared phone
run whose new or changed test has no clean try-out (exit 10; 7 stays the behind-main refusal of 19 Dec 2026), a test
version that went red as a test fault (exit 8) and a preview/ run before his Preview yes (exit 9). lab/ and try/ runs
are try-outs themselves and main has nothing new, so neither is gated. Seconds; no network (GitHub and the store are
fakes), git only in a temporary folder.

Run: python -m unittest discover -s scripts/ci -p 'test_dispatch_gates.py'
"""
import base64
import contextlib
import io
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import phone_gate as pg  # noqa: E402
import qa_dispatch as qd  # noqa: E402
import release_preflight as rp  # noqa: E402
import tryout_gate as G  # noqa: E402
import tryout_results as TR  # noqa: E402

FLOW = "apps/mobile/qa/uat-rel-f438a-pick.yaml"
PIN = "2.14.0"
TRY_OUT = ("REFUSED (try-out): uf438a has no clean try-out for this version. Push this branch to lab/x and wait for "
           "'clean'.")
FAULTY = ("REFUSED (faulty version): uf438a went red as a test fault in run 50275887354. Fix the test, try it out on "
          "lab/, then run it.")
PREVIEW = ("REFUSED (Preview): shared phone runs on preview/ wait for his Preview yes. Run a try-out on "
           "lab/pick-exercises-by-body-part instead.")


def git(cwd, *args):
    r = subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(r.stderr)
    return r.stdout.strip()


def write(root, rel, text):
    p = os.path.join(root, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def plan(**kw):
    out = {"android_parts": [], "android_flows": [], "ios_trials": [], "ios_flows": [], "whole_android": False,
           "whole_files": [], "whole_ios_sub": [], "code": {}, "refused": [], "part_of": {}}
    out.update(kw)
    return out


class DispatchGates(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        remote = os.path.join(self.tmp, "remote.git")
        self.root = os.path.join(self.tmp, "work")
        git(self.tmp, "init", "-q", "--bare", remote)
        git(self.tmp, "init", "-q", "-b", "main", self.root)
        for k, v in (("user.email", "t@example.com"), ("user.name", "t"), ("core.autocrlf", "false")):
            git(self.root, "config", k, v)
        git(self.root, "remote", "add", "origin", remote)
        write(self.root, ".github/actions/install-maestro/action.yml",
              f'name: x\ninputs:\n  version:\n    description: v\n    required: false\n    default: "{PIN}"\n')
        write(self.root, "apps/mobile/qa/uat-x.yaml", "appId: com.mettleup.app\n---\n- tapOn: Up next\n")
        git(self.root, "add", "-A")
        git(self.root, "commit", "-q", "-m", "main")
        git(self.root, "push", "-q", "origin", "main")
        self.main = git(self.root, "rev-parse", "HEAD")
        git(self.root, "checkout", "-q", "-b", "land/x")
        write(self.root, FLOW, "appId: com.mettleup.app\n---\n- tapOn: Up next\n")
        git(self.root, "add", "-A")
        git(self.root, "commit", "-q", "-m", "branch")
        self.head = git(self.root, "rev-parse", "HEAD")
        for b in ("land/x", "preview/pick-exercises-by-body-part", "lab/x"):
            git(self.root, "push", "-q", "origin", f"HEAD:refs/heads/{b}")
        git(self.root, "checkout", "-q", "main")
        import land
        self.key = land.change_key(self.main, self.head, cwd=self.root)
        self.records = []
        self.plan = plan(android_parts=["uf438a"], android_flows=[FLOW], part_of={FLOW: ["uf438a"]})
        self.tasks = None
        self.posts = []
        self.plan_calls = []

        @contextlib.contextmanager
        def tree(head, root=None):
            yield self.root

        def plan_for(*a, **k):
            self.plan_calls.append(a)
            return self.plan

        def load(kind=None, root=None):
            return [r for r in self.records if kind is None or r.get("kind") == kind]

        def api(path):
            if "/commits/" in path:
                return {"sha": self.main if path.endswith("/main") else self.head}
            if "/contents/" in path:
                if self.tasks is None:
                    raise RuntimeError("HTTP Error 404: Not Found")
                return {"content": base64.b64encode(self.tasks.encode()).decode()}
            return {"workflow_runs": []}

        patches = [mock.patch.object(G, "head_tree", tree), mock.patch.object(G, "plan_for", plan_for),
                   mock.patch.object(TR, "load_records", load), mock.patch.object(pg, "api", api),
                   mock.patch.object(pg, "api_post", lambda path, body: self.posts.append((path, body))),
                   mock.patch.object(pg, "TOKEN", "t"), mock.patch.object(pg, "REPO", "o/r"),
                   mock.patch.object(rp, "cert_env", lambda env: None),
                   mock.patch.object(qd, "behind_stop", lambda *a, **k: None),
                   mock.patch.object(qd, "GATE_ROOT", self.root), mock.patch.object(qd.time, "sleep", lambda s: None)]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def run_main(self, *args):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = qd.main(list(args))
        return code, out.getvalue()

    def clean(self):
        ids = TR.file_ids("android", FLOW, self.head, None, root=self.root)
        return [{"test": FLOW, "kind": "android", "profile": p, "verdict": "clean", "file_ids": ids, "app_key": "K",
                 "change_key": self.key, "maestro": PIN, "image": "i", "runtime": "r"} for p in ("owner", "default")]

    def test_a_new_flow_without_a_try_out_exits_10_and_posts_nothing(self):
        code, out = self.run_main("--ref", "land/x", "--only", "uf438a")
        self.assertEqual(code, 10, out)
        self.assertIn(TRY_OUT, out)
        self.assertEqual(self.posts, [])

    def test_clean_owner_and_default_records_start_the_run(self):
        self.records = self.clean()
        code, out = self.run_main("--ref", "land/x", "--only", "uf438a")
        self.assertEqual(code, 0, out)
        self.assertEqual(len(self.posts), 1)
        self.assertIn("STARTED", out)

    def test_a_faulty_version_exits_8(self):
        blob = TR.file_ids("android", FLOW, self.head, None, root=self.root)[0][:12]
        self.records = self.clean() + [{"kind": "faulty", "test": FLOW, "blob": blob, "run_id": "50275887354",
                                        "label": "WRONG TEST", "tf": "", "words": "", "date": "2026-12-19"}]
        code, out = self.run_main("--ref", "land/x", "--only", "uf438a")
        self.assertEqual(code, 8, out)
        self.assertIn(FAULTY, out)
        self.assertEqual(self.posts, [])

    def test_a_faulty_version_names_the_family(self):
        blob = TR.file_ids("android", FLOW, self.head, None, root=self.root)[0][:12]
        self.records = [{"kind": "faulty", "test": FLOW, "blob": blob, "run_id": "50275887354", "label": "WRONG TEST",
                         "tf": "", "words": "Up next", "date": "2026-12-19"}]
        import selector_check
        with mock.patch.object(selector_check, "uses", lambda flows, x: ["uat-x.yaml"]):
            code, out = self.run_main("--ref", "land/x", "--only", "uf438a")
        self.assertEqual(code, 8, out)
        self.assertIn(FAULTY + "\nSame word or id in: uat-x.yaml", out)

    def test_preview_without_his_yes_exits_9(self):
        self.tasks = "- [ ] 8.2 After his \"looks good\": writes `Preview yes: ...`\n"
        code, out = self.run_main("--ref", "preview/pick-exercises-by-body-part", "--only", "uf438a")
        self.assertEqual(code, 9, out)
        self.assertIn(PREVIEW, out)
        self.assertEqual(self.posts, [])
        self.tasks = None  # no tasks.md at all counts as no line
        self.assertEqual(self.run_main("--ref", "preview/pick-exercises-by-body-part", "--only", "uf438a")[0], 9)

    def test_preview_with_his_yes_goes_on_to_the_gate(self):
        self.tasks = 'Preview yes: "looks good" (2026-12-19 10:00)\n'
        code, out = self.run_main("--ref", "preview/pick-exercises-by-body-part", "--only", "uf438a")
        self.assertEqual(code, 10, out)
        self.assertIn("has no clean try-out", out)

    def test_the_nightly_on_main_is_never_refused(self):
        code, out = self.run_main("--ref", "main", "--nightly")
        self.assertEqual(code, 0, out)
        self.assertEqual(self.plan_calls, [])
        self.assertEqual(len(self.posts), 1)

    def test_a_full_ref_reads_like_its_short_name(self):
        # lean-enforce decision 0 (b): "refs/heads/main" is main, "refs/heads/lab/x" is a try-out
        self.assertFalse(qd.gated("refs/heads/main"))
        self.assertFalse(qd.gated("refs/heads/lab/x"))
        self.assertTrue(qd.gated("refs/heads/land/x"))

    def test_a_lab_round_is_not_gated(self):
        code, out = self.run_main("--ref", "lab/x", "--only", "uf438a")
        self.assertEqual(code, 0, out)
        self.assertEqual(self.plan_calls, [])

    def test_check_with_every_gate_passing_prints_ok_and_posts_nothing(self):
        self.records = self.clean()
        code, out = self.run_main("--ref", "land/x", "--only", "uf438a", "--check")
        self.assertEqual(code, 0, out)
        self.assertIn("OK: no run with only=uf438a", out)
        self.assertEqual(self.posts, [])

    def test_a_store_error_fails_closed(self):
        with mock.patch.object(TR, "load_records", mock.Mock(side_effect=RuntimeError("no store"))):
            code, out = self.run_main("--ref", "land/x", "--only", "uf438a")
        self.assertEqual(code, 1, out)
        self.assertIn("cannot read try-out results: no store", out)
        self.assertEqual(self.posts, [])


if __name__ == "__main__":
    unittest.main()
