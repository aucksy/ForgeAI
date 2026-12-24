"""R-1099 (faster-release-check D8, tasks 3.1 and 3.2): the release run repeats no green test, nothing goes out before
every job of it is green, and every test it used to run has a home in the build check (ci.yml).

Run: python3 -m unittest discover -s scripts/ci -p 'test_release_run.py'   (ci.yml runs it)
"""
import fnmatch
import glob
import os
import re
import unittest

import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
WORKFLOWS = os.path.abspath(os.path.join(HERE, "..", "..", ".github", "workflows"))
WATCH = ":wear:testReleaseUnitTest :forge-rest:testReleaseUnitTest"
# Tests of the four other branches of this change: on a work branch they may be missing, on land/ and main never.
NEW_TESTS = ("must_pass", "not_working", "database_job", "release_items")


def load(name):
    with open(os.path.join(WORKFLOWS, name), encoding="utf-8") as f:
        return yaml.safe_load(f)


def needs(job):
    n = job.get("needs") or []
    return {n} if isinstance(n, str) else set(n)


def upstream(jobs, name):
    """Every job that must be green before `name` starts (needs, and the needs of those). PURE."""
    seen, todo = set(), [name]
    while todo:
        for n in needs(jobs[todo.pop()]):
            if n not in seen:
                seen.add(n)
                todo.append(n)
    return seen


def runs(job):
    return "\n".join(s.get("run") or "" for s in job.get("steps") or [])


def starts(job, event, ref, results):
    """Does GitHub start this job? Its `if` with github.event_name, github.ref and needs.*.result filled in; without a
    status function GitHub adds success(): every needed job green. PURE."""
    cond = " ".join(str(job.get("if") or "success()").split())
    green = all(results.get(n) == "success" for n in needs(job))
    text = re.sub(r"needs\.([\w-]+)\.result", lambda m: repr(results[m.group(1)] if m.group(1) in needs(job) else ""), cond)
    text = text.replace("github.event_name", repr(event)).replace("github.ref", repr(ref))
    text = text.replace("&&", " and ").replace("||", " or ")
    ok = eval(text, {"__builtins__": {}}, {  # noqa: S307 - our own workflow file
        "startsWith": lambda a, b: a.startswith(b), "always": lambda: True, "success": lambda: green})
    return bool(ok) and (green or "always()" in cond)


def test_patterns(text):
    """The test files a workflow's text runs (unittest patterns). PURE."""
    return set(re.findall(r"-p ['\"]?(test_[\w*]+\.py)", text))


class ReleaseRun(unittest.TestCase):
    def setUp(self):
        self.jobs = load("release-apk.yml")["jobs"]

    def test_publish_waits_for_the_gate_the_build_and_the_update_proof(self):
        self.assertEqual(needs(self.jobs["publish"]), {"phone-gate", "build", "update-proof"})

    def senders(self):
        """Every job that can send something out: it writes to the repository or signs in elsewhere, or calls a workflow."""
        out = {n for n, j in self.jobs.items() if j.get("uses") or "action-gh-release" in str(j)
               or {"contents", "id-token", "packages", "deployments"}
               & {k for k, v in (j.get("permissions") or {}).items() if v == "write"}}
        self.assertEqual(out, {"publish", "play-upload"})
        return out

    def test_only_a_pushed_tag_with_every_proof_green_sends_something_out(self):
        """Review of 23 Dec 2026, finding 1: a run started by hand on a tag, with the phone gate skipped, published."""
        green = {n: "success" for n in self.jobs}
        tag = "refs/tags/v0.88.0"
        for name in self.senders():
            job = self.jobs[name]
            self.assertTrue(starts(job, "push", tag, green), name)
            self.assertFalse(starts(job, "workflow_dispatch", tag, green), name)
            self.assertFalse(starts(job, "push", "refs/heads/main", green), name)
            for proof in ("phone-gate", "build", "update-proof"):
                self.assertIn(f"needs.{proof}.result == 'success'", str(job["if"]), name)
                for bad in ("failure", "cancelled", "skipped"):
                    self.assertFalse(starts(job, "push", tag, {**green, proof: bad}), f"{name}: {proof} {bad}")
        self.assertFalse(starts(self.jobs["play-upload"], "push", tag, {**green, "publish": "failure"}))

    def test_a_signed_build_stays_one_day_only(self):
        """Finding 9: the build runs beside the gate, so its signed files exist before the gate is green."""
        up = [s for j in self.jobs.values() for s in j.get("steps") or []
              if "upload-artifact" in str(s.get("uses")) and "mettleup-" in str(s["with"].get("path"))]
        self.assertEqual([(s["with"]["name"], s["with"].get("retention-days")) for s in up], [("forgeai-build", 1)])

    def test_the_files_that_make_a_crash_readable_go_out_with_the_release(self):
        """R-1139: the JS source map and the Kotlin/Java names, from the build job to the published release."""
        build, publish = self.jobs["build"]["steps"], self.jobs["publish"]["steps"]
        kept = next(s for s in build if (s.get("with") or {}).get("name") == "forgeai-build")["with"]["path"]
        sent = next(s for s in publish if "action-gh-release" in str(s.get("uses")))["with"]["files"]
        for files in (kept, sent):
            self.assertLessEqual({"mettleup-*.js.map", "mettleup-*.mapping.txt"}, set(files.split()))
        stage = next(s for s in build if s.get("name") == "Stage artifacts")["run"]
        self.assertIn("app/build/outputs/mapping/release/mapping.txt", stage)
        self.assertIn('cp "$NAMES" "mettleup-${GITHUB_REF_NAME}.mapping.txt"', stage)
        self.assertRegex(stage, r"::warning::No mapping\.txt")  # a missing file never stops a release

    def test_the_signing_key_stays_in_the_build_job(self):
        self.assertEqual([n for n, j in self.jobs.items() if "ANDROID_KEYSTORE" in str(j)], ["build"])

    def test_nothing_goes_out_when_one_of_them_is_not_green(self):
        for name, job in self.jobs.items():
            if name not in self.senders():
                continue
            self.assertLessEqual({"phone-gate", "build", "update-proof"}, upstream(self.jobs, name), name)
            # always() / failure() / !cancelled() would start the job after a red one.
            self.assertNotRegex(str(job.get("if")), r"always\(|failure\(|cancelled\(", name)
        for name in ("phone-gate", "build", "update-proof", "publish"):
            self.assertFalse(self.jobs[name].get("continue-on-error"), name)
            self.assertNotIn("always()", str(self.jobs[name].get("if")), name)
            for s in self.jobs[name]["steps"]:
                self.assertFalse(s.get("continue-on-error"), f"{name}: {s.get('name')}")

    def test_the_build_starts_beside_the_gate(self):
        self.assertEqual(needs(self.jobs["build"]), set())
        self.assertEqual(needs(self.jobs["update-proof"]), {"build"})

    def test_the_build_job_runs_no_test_again(self):
        body = runs(self.jobs["build"])
        for again in ("npm run typecheck", "npm test", "unittest", "UnitTest"):
            self.assertNotIn(again, body)

    def test_the_release_s_own_checks_stay(self):
        names = [s.get("name") for s in self.jobs["build"]["steps"]]
        for kept in ("Work out the version", "Sign with key rotation (APK) and the release key (AAB)",
                     "Watch APK signed by the same key as the phone APK",
                     "Release checks (signing, version, permissions, 16 KB, size)"):
            self.assertIn(kept, names)
        gate = [s.get("name") for s in self.jobs["phone-gate"]["steps"]]
        for kept in ("Require a passing phone test on this commit", "No Gaps release gate (every change card finished)",
                     "Release notes check (What's new, Play, the watch)"):
            self.assertIn(kept, gate)


class BuildCheck(unittest.TestCase):
    def setUp(self):
        self.ci = load("ci.yml")["jobs"]

    def test_the_watch_tests_have_a_job_that_can_turn_the_check_red(self):
        job = self.ci["watch-tests"]
        self.assertIn(WATCH, runs(job))
        self.assertFalse(job.get("continue-on-error"))
        self.assertEqual(needs(job), {"scope", "inherit"})
        self.assertEqual(job["if"], self.ci["mobile"]["if"])
        self.assertIn("watch-tests", needs(self.ci["tell-robot"]))

    def test_every_script_test_runs_in_some_workflow(self):
        """The release run used to run every scripts/ci/test_*.py; without it a new one could run nowhere."""
        used = set()
        for path in glob.glob(os.path.join(WORKFLOWS, "*.yml")):
            with open(path, encoding="utf-8") as f:
                used |= test_patterns(f.read())
        homeless = []
        for path in glob.glob(os.path.join(HERE, "test_*.py")):
            with open(path, encoding="utf-8") as f:
                is_test = "TestCase" in f.read()
            name = os.path.basename(path)
            if is_test and name[5:-3] not in NEW_TESTS and not any(fnmatch.fnmatch(name, p) for p in used):
                homeless.append(name)
        self.assertEqual(homeless, [], "add it to a step of ci.yml's check job")

    def test_the_new_tests_are_run_and_a_missing_one_is_red_after_the_merge(self):
        step = next(s for s in self.ci["check"]["steps"] if s.get("name") == "Release run self-tests (R-1099)")
        self.assertIn(f"for t in {' '.join(NEW_TESTS)}; do", step["run"])
        self.assertRegex(step["run"], r"refs/heads/main\|refs/heads/land/\*\) echo \"::error::.*exit 1")


if __name__ == "__main__":
    unittest.main()
