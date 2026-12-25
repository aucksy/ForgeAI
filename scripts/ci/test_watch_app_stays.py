"""R-1275: watch_app_stays.py tells when a normal iPhone upload takes the Apple Watch app off the owner's watch
(openspec/changes/apple-watch-first-test-build, design 6). GitHub is a double."""
import contextlib
import io
import os
import sys
import tempfile
import unittest
import urllib.error
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import watch_app_stays as was  # noqa: E402

NORMAL = "iPhone upload to TestFlight (draft, not in use yet)"
TRY = "Apple Watch test build for Aakash, try"
UPLOAD = "Apple Watch test build for Aakash, upload"
AFTER = "watch-after (only Aakash gets it)"
MARK = "mark (internal only, or switched off)"
GIVE = "give (only Aakash gets it)"
BUTTON = 'open the run 570 of ios-release.yml at GitHub and press "Re-run" at its job watch-after'


def run(number, title, status="completed"):
    return {"id": number * 10, "run_number": number, "display_title": title, "status": status}


def job(name, conclusion, attempt=1, **steps):
    """steps: the ends of the steps `mark` and `give`; without them both end like the job."""
    ends = [("Apple key", "success"), (MARK, steps.get("mark", conclusion)), (GIVE, steps.get("give", conclusion))]
    return {"name": name, "conclusion": conclusion, "run_attempt": attempt, "id": 9000 + attempt,
            "steps": [{"name": n, "conclusion": c} for n, c in ends]}


class Case(unittest.TestCase):
    SENT = {57: [job("upload", "success"), job(AFTER, "success")]}

    def go(self, runs, jobs=None, *flags):
        """(exit code, printed, summary). runs = the newest first, or an error; jobs = {run number: its jobs}."""
        self.asked = []

        def api(path):
            self.asked.append(path)
            if isinstance(runs, Exception):
                raise runs
            page = int(path.rsplit("page=", 1)[1])
            if "/workflows/ios-release.yml/runs?" in path:
                rows, key = runs, "workflow_runs"
            else:
                rows, key = (jobs or {})[int(path.split("/actions/runs/")[1].split("/")[0]) // 10], "jobs"
            return {key: rows[100 * (page - 1):100 * page]}
        out = io.StringIO()
        with tempfile.TemporaryDirectory() as d, mock.patch.object(was.pg, "api", api), \
                contextlib.redirect_stdout(out), contextlib.redirect_stderr(io.StringIO()):
            summary = os.path.join(d, "s.md")
            code = was.main(["--summary", summary, *flags])
            text = ""
            if os.path.exists(summary):
                with open(summary, encoding="utf-8") as f:
                    text = f.read()
        return code, out.getvalue(), text


class Warns(Case):
    def test_no_watch_run(self):
        code, out, summary = self.go([run(56, NORMAL)])
        self.assertEqual((code, out.strip(), summary), (0, "No Apple Watch test build yet.", ""))

    def test_only_a_try(self):
        code, out, _ = self.go([run(57, TRY)])
        self.assertEqual((code, out.strip()), (0, "No Apple Watch test build yet."))
        self.assertEqual(len(self.asked), 1)

    def test_an_upload_that_was_skipped_is_not_sent(self):
        code, out, _ = self.go([run(57, UPLOAD)], {57: [job("watch-first (x)", "failure"), job("upload", "skipped")]})
        self.assertEqual((code, out.strip()), (0, "No Apple Watch test build yet."))

    def test_an_upload_that_ended_before_its_mac_job_is_not_sent(self):
        self.assertIn("No Apple Watch test build yet.", self.go([run(57, UPLOAD)], {57: [job("watch-first", "failure")]})[1])

    def test_sent(self):
        code, out, summary = self.go([run(58, NORMAL), run(57, UPLOAD)], self.SENT)
        self.assertEqual(code, 0)
        self.assertEqual(out.strip(), "::warning::" + was.WORDS)
        self.assertIn(was.WORDS, summary)
        self.assertTrue(was.WORDS.startswith("When Aakash installs this build, MettleUp leaves his Apple Watch, with each "
                                             "set that the iPhone does not have yet. Tell him before:"))

    def test_sent_long_ago_on_the_second_page(self):
        runs = [run(n, NORMAL) for n in range(260, 57, -1)] + [run(57, UPLOAD)]
        self.assertIn("::warning::", self.go(runs, self.SENT)[1])

    def test_a_red_mac_job_counts_as_sent(self):
        self.assertIn("::warning::", self.go([run(57, UPLOAD)], {57: [job("upload", "failure")]})[1])

    def test_a_second_start_that_was_skipped_does_not_hide_the_first(self):
        jobs = {57: [job("upload", "success", 1), job("upload", "skipped", 2)]}
        self.assertIn("::warning::", self.go([run(57, UPLOAD)], jobs)[1])

    def test_the_list_cannot_be_read(self):
        code, out, summary = self.go(urllib.error.URLError("no answer"))
        self.assertEqual(code, 0)
        self.assertEqual(out.strip(), "::warning::It is not known if Aakash has an Apple Watch test build. If he has one: "
                         + was.WORDS)
        self.assertIn("It is not known", summary)


class Stop(Case):
    def test_sent_is_red(self):
        code, out, _ = self.go([run(57, UPLOAD)], self.SENT, "--stop")
        self.assertEqual(code, 1)
        self.assertIn("::error::", out)

    def test_none_is_green(self):
        self.assertEqual(self.go([run(56, NORMAL), run(55, TRY)], None, "--stop")[0], 0)

    def test_not_known_is_red(self):
        code, out, _ = self.go(urllib.error.URLError("no answer"), None, "--stop")
        self.assertEqual(code, 1)
        self.assertIn("It is not known", out)


class Small(Case):
    def test_the_numbers_of_the_watch_runs(self):
        rows = [run(59, UPLOAD), run(58, NORMAL), run(57, TRY)]
        with mock.patch.object(was.pg, "api", lambda path: {"workflow_runs": rows}):
            self.assertEqual(was.watch_numbers(), [59, 57])

    def test_the_command_that_starts_only_the_newest_watch_after(self):
        jobs = [job("upload", "success"), job(AFTER, "failure", 2), job(AFTER, "failure", 1)]
        self.assertEqual(was.again(570, jobs), "gh run rerun --job 9002")
        self.assertEqual(was.again(570, jobs[:1]), BUTTON)

    def test_again_prints_the_command_for_the_workflow(self):
        self.assertEqual(self.go([], {57: [job(AFTER, None)]}, "--again", "570")[:2], (0, "gh run rerun --job 9001\n"))
        self.assertEqual(self.go(urllib.error.URLError("x"), None, "--again", "570")[:2], (0, BUTTON + "\n"))


class Settled(Case):
    def settled(self, *jobs, status="completed"):
        return self.go([run(58, NORMAL), run(57, UPLOAD, status)], {57: list(jobs)}, "--settled")

    def test_the_last_job_is_green_although_the_run_is_red(self):
        self.assertEqual(self.settled(job("upload", "failure"), job(AFTER, "success"))[0], 0)

    def test_the_last_job_is_red_or_still_running(self):
        for end in ("failure", None):
            with self.subTest(end=end):
                code, out, _ = self.settled(job("upload", "success"), job(AFTER, end))
                self.assertEqual(code, 1)
                self.assertEqual(out.strip(), "::error::The Apple Watch test build 57 is not checked yet. Start only its "
                                              "job watch-after again, then this one: gh run rerun --job 9001")

    def test_only_the_step_mark_counts(self):
        # Apple refused the build, or did not take the group: the mark is good, and the beta review may go on.
        self.assertEqual(self.settled(job("upload", "success"), job(AFTER, "failure", mark="success"))[0], 0)
        self.assertEqual(self.settled(job("upload", "success"), job(AFTER, None, mark="success", give=None))[0], 0)
        self.assertEqual(self.settled(job("upload", "success"), job(AFTER, "failure", mark="failure", give="skipped"))[0], 1)

    def test_a_job_that_broke_before_its_step_mark(self):
        self.assertEqual(self.settled(job("upload", "success"), job(AFTER, "failure", mark="skipped"))[0], 1)
        self.assertEqual(self.settled(job("upload", "success"), {**job(AFTER, "failure"), "steps": []})[0], 1)

    def test_an_older_attempt_does_not_win(self):
        jobs = [job("upload", "success", 1), job(AFTER, "success", 1), job(AFTER, "failure", 2)]
        for order in (jobs, jobs[::-1]):
            code, out, _ = self.settled(*order)
            self.assertEqual(code, 1)
            self.assertIn("--job 9002", out)

    def test_the_jobs_of_each_attempt_are_read(self):
        self.settled(job("upload", "success"), job(AFTER, "success"))
        self.assertIn("/actions/runs/570/jobs?filter=all&", self.asked[1])

    def test_the_mac_still_builds(self):
        self.assertEqual(self.settled(job("upload", None), status="in_progress")[0], 1)

    def test_a_run_that_has_not_reached_its_mac_job(self):
        self.assertEqual(self.settled(job("watch-first", None), status="in_progress")[0], 1)

    def test_started_again_and_green(self):
        self.assertEqual(self.settled(job("upload", "success", 1), job(AFTER, "failure", 1), job(AFTER, "success", 2))[0], 0)

    def test_sent_again_and_not_checked_again(self):
        self.assertEqual(self.settled(job("upload", "success", 1), job(AFTER, "success", 1), job("upload", "failure", 2))[0], 1)

    def test_only_the_newest_sent_build_counts(self):
        runs = [run(59, UPLOAD), run(58, UPLOAD), run(57, UPLOAD)]
        jobs = {59: [job("upload", "skipped")], 58: [job("upload", "success"), job(AFTER, "success")],
                57: [job("upload", "success"), job(AFTER, "failure")]}
        self.assertEqual(self.go(runs, jobs, "--settled")[0], 0)

    def test_none_sent_is_green(self):
        self.assertEqual(self.go([run(56, NORMAL)], None, "--settled")[0], 0)

    def test_not_known_is_red_after_three_tries(self):
        out = io.StringIO()
        with mock.patch.object(was.pg.urllib.request, "urlopen", side_effect=urllib.error.URLError("no answer")) as net, \
                mock.patch.object(was.pg.time, "sleep"), contextlib.redirect_stdout(out), \
                contextlib.redirect_stderr(io.StringIO()):
            code = was.main(["--settled"])
        self.assertEqual((code, net.call_count), (1, 3))
        self.assertIn("It is not known", out.getvalue())


if __name__ == "__main__":
    unittest.main()
