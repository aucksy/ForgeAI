"""The dispatcher starts iPhone runs (R-1099 12a A4.9; task 4.7): `qa_dispatch.py --phone ios` checks the names
against ios.yml's TRIAL_NAMES at head, runs the same Preview and try-out gates as Android, refuses an iPhone twin and
starts ios.yml with the names comma-joined (ios.yml deletes spaces from `only`). Android calls are unchanged.
Seconds; no network (a fake GitHub API).

Run: python -m unittest discover -s scripts/ci -p 'test_dispatch_ios.py'
"""
import base64
import contextlib
import io
import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import phone_gate as pg  # noqa: E402
import qa_dispatch as qd  # noqa: E402
import release_preflight as rp  # noqa: E402

HEAD = "0123456789ab" + "c" * 28
IOS_YML = ('jobs:\n  flows:\n    steps:\n      - run: |\n          TRIAL_NAMES="ios-first-screens ios-full-workout '
           'ios-gate-qr ios-r951 ios-r950 ios-r1014"\n')


class DispatchIos(unittest.TestCase):
    def setUp(self):
        self.posts = []
        self.runs = []
        self.tasks = None
        self.gates = []
        self.gate_result = ([], 0)

        def api(path):
            if "/commits/" in path:
                return {"sha": HEAD}
            if "/contents/.github/workflows/ios.yml" in path:
                return {"content": base64.b64encode(IOS_YML.encode()).decode()}
            if "/contents/" in path:
                if self.tasks is None:
                    raise RuntimeError("HTTP Error 404: Not Found")
                return {"content": base64.b64encode(self.tasks.encode()).decode()}
            return {"workflow_runs": list(self.runs)}

        def gate(ref, head, scope, root=None):
            self.gates.append((ref, head, scope))
            return self.gate_result

        patches = [mock.patch.object(pg, "api", api),
                   mock.patch.object(pg, "api_post", lambda path, body: self.posts.append((path, body))),
                   mock.patch.object(pg, "TOKEN", "t"), mock.patch.object(pg, "REPO", "o/r"),
                   mock.patch.object(rp, "cert_env", lambda env: None),
                   mock.patch.object(qd, "behind_stop", lambda *a, **k: None),
                   mock.patch.object(qd, "gate_stop", gate), mock.patch.object(qd.time, "sleep", lambda s: None)]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)

    def run_main(self, *args):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = qd.main(list(args))
        return code, out.getvalue()

    def test_a_trial_posts_once_to_ios_yml(self):
        code, out = self.run_main("--phone", "ios", "--ref", "land/x", "--only", "ios-gate-qr")
        self.assertEqual(code, 0, out)
        self.assertEqual(self.posts, [("/repos/o/r/actions/workflows/ios.yml/dispatches",
                                       {"ref": "land/x", "inputs": {"only": "ios-gate-qr"}})])
        self.assertEqual(self.gates, [("land/x", HEAD, "ios:ios-gate-qr")])
        self.assertIn("STARTED: ios.yml only=ios-gate-qr on land/x (0123456789ab)", out)

    def test_a_whole_run_on_main(self):
        code, out = self.run_main("--phone", "ios", "--ref", "main")
        self.assertEqual(code, 0, out)
        self.assertEqual(self.posts[0][1], {"ref": "main", "inputs": {"only": ""}})
        self.assertIn("only=(whole run)", out)

    def test_two_names_are_split_and_comma_joined(self):
        code, out = self.run_main("--phone", "ios", "--ref", "land/x", "--only", "ios-full-workout ios-r951",
                                  "--mac", "macos-15")
        self.assertEqual(code, 0, out)
        self.assertEqual(self.posts[0][1]["inputs"], {"only": "ios-full-workout,ios-r951", "mac": "macos-15"})

    def test_an_unknown_name_exits_1(self):
        code, out = self.run_main("--phone", "ios", "--ref", "land/x", "--only", "ios-r1060-door-light")
        self.assertEqual(code, 1)
        self.assertIn("ERROR: unknown iPhone name: ios-r1060-door-light (ios.yml TRIAL_NAMES)", out)
        self.assertEqual(self.posts, [])

    def test_a_name_that_runs_alone_exits_1(self):
        code, out = self.run_main("--phone", "ios", "--ref", "land/x", "--only", "ios-gate-qr,ios-r950")
        self.assertEqual(code, 1)
        self.assertIn("ERROR: ios-r950 runs alone: start it in its own run", out)

    def test_a_running_twin_exits_3(self):
        self.runs = [{"id": 99, "status": "in_progress", "head_sha": HEAD, "head_branch": "land/x",
                      "display_title": "iPhone trial only=ios-gate-qr [land 0123456789ab]", "html_url": "u"}]
        code, out = self.run_main("--phone", "ios", "--ref", "land/x", "--only", "ios-gate-qr")
        self.assertEqual(code, 3, out)
        self.assertIn("REFUSED: run 99 (in_progress) already runs only=ios-gate-qr on 0123456789ab", out)
        self.assertEqual(self.posts, [])

    def test_android_only_options_exit_1(self):
        for args, name in ((["--profile", "owner"], "profile"), (["--api", "35"], "api"), (["--env", "a=b"], "env"),
                           (["--extra", "x"], "extra")):
            code, out = self.run_main("--phone", "ios", "--ref", "land/x", "--only", "ios-gate-qr", *args)
            self.assertEqual(code, 1, args)
            self.assertIn(f"ERROR: --{name} is for Android runs only", out)
        self.assertEqual(self.posts, [])

    def test_preview_without_his_yes_exits_9(self):
        code, out = self.run_main("--phone", "ios", "--ref", "preview/x", "--only", "ios-gate-qr")
        self.assertEqual(code, 9, out)
        self.assertIn("REFUSED (Preview)", out)

    def test_the_try_out_gate_refuses(self):
        self.gate_result = (["REFUSED (try-out): .maestro/ios/ios-x.yaml has no clean try-out"], 10)
        code, out = self.run_main("--phone", "ios", "--ref", "land/x", "--only", "ios-gate-qr")
        self.assertEqual(code, 10, out)
        self.assertEqual(self.posts, [])

    def test_ios_key(self):
        self.assertEqual(qd.ios_key("iPhone trial only=ios-a,ios-b [land 0123456789ab]"),
                         frozenset({"ios-a", "ios-b"}))
        self.assertEqual(qd.ios_key("iPhone build (simulator)"), frozenset())
        self.assertIsNone(qd.ios_key("Device QA (Android emulator)"))

    def test_android_today_is_unchanged(self):
        code, out = self.run_main("--ref", "land/x", "--only", "u731", "--profile", "owner")
        self.assertEqual(code, 0, out)
        self.assertEqual(self.posts, [("/repos/o/r/actions/workflows/qa-device.yml/dispatches",
                                       {"ref": "land/x", "inputs": {"only": "u731", "profile": "owner", "api": "34"}})])


if __name__ == "__main__":
    unittest.main()
