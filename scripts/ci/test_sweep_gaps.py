#!/usr/bin/env python3
"""Self-tests for scripts/ci/sweep_gaps.py (landing-train D proof, F406 change 11, R-1091). Made-up runs, no network.

Run: python3 -m unittest discover -s scripts/ci -p 'test_sweep_gaps.py'
"""
import io
import os
import sys
import unittest
from contextlib import redirect_stdout
from datetime import datetime, timedelta, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import sweep_gaps  # noqa: E402
from land import ARM_STEP, SWEEP_STEP  # noqa: E402

DAY = "2026-12-20"
T0 = datetime(2026, 12, 20, tzinfo=timezone.utc)
ARMED = "Next sweep armed for 00:33 UTC (re-arm by run 1: b: CI or main's check is going)"
NOTHING = "No re-arm: nothing waits that the robot can move on by itself."
SLEPT = "::warning::Re-arm not started: <urlopen error>"
STOPPED = ("::warning::The landing robot did not finish 6 sweeps in a row; re-arming stopped. Look at the step "
           "\"Robot self-test (seconds)\" or \"Land what is green\" of run 9.")


def at(minutes):
    return T0 + timedelta(minutes=minutes)


def iso(t):
    return t.strftime("%Y-%m-%dT%H:%M:%SZ")


def job_log(rearm_text, sweep_text="Sweep finished"):
    return "\n".join([
        "2026-12-20T00:00:01.0000000Z ##[group]Run python3 scripts/ci/land.py sweep",
        f"2026-12-20T00:00:02.0000000Z {sweep_text}",
        "2026-12-20T00:00:03.0000000Z ##[group]Run python3 scripts/ci/land.py rearm",
        f"2026-12-20T00:00:04.0000000Z {rearm_text}",
        "2026-12-20T00:00:05.0000000Z ##[group]Run actions/checkout post",
        "2026-12-20T00:00:06.0000000Z Post job cleanup.",
    ])


def job(jid, start, end, conclusion="success", sweep="success", arm="success", name="land"):
    steps = [{"name": SWEEP_STEP, "conclusion": sweep}]
    if arm is not None:
        steps.append({"name": ARM_STEP, "conclusion": arm})
    return {"id": jid, "name": name, "conclusion": conclusion, "started_at": iso(start),
            "completed_at": iso(end) if end else None, "steps": steps}


class FakeGitHub:
    """Serves made-up land.yml runs: runs = [(run id, day, job dict, job log text or Exception or None)]."""

    def __init__(self, runs):
        self.runs = runs
        self.paths = []

    def __call__(self, path):
        self.paths.append(path)
        if "/actions/workflows/land.yml/runs?" in path:
            day = path.split("created=")[1].split("&")[0]
            return {"workflow_runs": [{"id": rid} for rid, d, _, _ in self.runs if d == day]}
        if path.endswith("/jobs"):
            rid = int(path.split("/runs/")[1].split("/")[0])
            return {"jobs": [j for r, _, j, _ in self.runs if r == rid]}
        if path.endswith("/logs"):
            jid = int(path.split("/jobs/")[1].split("/")[0])
            log = [lg for _, _, j, lg in self.runs if j["id"] == jid][0]
            if isinstance(log, Exception):
                raise log
            return log
        raise AssertionError(f"unexpected path {path}")


NEXT_DAY = "2026-12-21"


def run_main(runs, now):
    fake = FakeGitHub(runs)
    out = io.StringIO()
    with redirect_stdout(out):
        code = sweep_gaps.main([DAY], gh=fake, now=now)
    return code, out.getvalue(), fake


class Gaps(unittest.TestCase):
    def test_a_gaps_28_30_31_and_29_to_the_next_day_pass(self):
        runs = [
            (1, DAY, job(11, at(0), at(5)), job_log(ARMED)),
            (2, DAY, job(12, at(33), at(40)), job_log(ARMED)),
            (3, DAY, job(13, at(70), at(75)), job_log(ARMED)),
            (4, DAY, job(14, at(106), at(23 * 60 + 50)), job_log(ARMED)),
            (5, NEXT_DAY, job(15, at(24 * 60 + 19), at(24 * 60 + 25)), None),  # next day: read for its start only
        ]
        code, out, fake = run_main(runs, now=at(36 * 60))
        self.assertEqual(code, 0, out)
        self.assertIn("1 ended 00:05:00 next robot 2 at 00:33:00: 28 min", out)
        self.assertIn("2 ended 00:40:00 next robot 3 at 01:10:00: 30 min", out)
        self.assertIn("3 ended 01:15:00 next robot 4 at 01:46:00: 31 min", out)
        self.assertIn("4 ended 23:50:00 next robot 5 at 00:19:00: 29 min", out)
        self.assertIn("Longest gap: 31 min (run 3 to run 4)", out)
        self.assertTrue(out.rstrip().endswith("PASS"))
        self.assertFalse([p for p in fake.paths if "/jobs/15/logs" in p], "a next-day run's log is never read")
        self.assertNotIn("5 ended", out, "a next-day run is never judged")
        self.assertTrue(all(p.startswith("/repos/aucksy/ForgeAI/actions/") for p in fake.paths))

    def test_b_the_proof_catches_a_robot_that_slept(self):
        runs = [
            (1, DAY, job(11, at(0), at(5)), job_log(SLEPT)),
            (2, DAY, job(12, at(55), at(60)), job_log(NOTHING)),
        ]
        code, out, _ = run_main(runs, now=at(600))
        self.assertEqual(code, 1, out)
        self.assertIn("1 ended 00:05:00 next robot 2 at 00:55:00: 50 min", out)
        self.assertIn("FAIL: run 1 ended 00:05:00 and the next robot run 2 started 50 min later.", out)
        self.assertIn("Cloudflare timer, which needs a GitHub key through the key box and his separate yes.", out)

    def test_c_the_proof_skips_runs_with_nothing_waiting(self):
        runs = [
            (1, DAY, job(11, at(0), at(5)), job_log(NOTHING)),
            (2, DAY, job(12, at(185), at(190)), job_log(ARMED)),
            (3, DAY, job(13, at(219), at(225)), job_log(NOTHING)),
        ]
        code, out, _ = run_main(runs, now=at(600))
        self.assertEqual(code, 0, out)
        self.assertIn("2 ended 03:10:00 next robot 3 at 03:39:00: 29 min", out)
        self.assertNotIn("180 min", out)
        self.assertNotIn("1 ended", out)
        self.assertIn("PASS", out)

    def test_d_re_arming_stopped_is_not_counted(self):
        runs = [{"id": 1, "start": at(0), "end": at(5), "log": STOPPED, "failed": False},
                {"id": 2, "start": at(300), "end": at(305), "log": NOTHING, "failed": False}]
        self.assertEqual(sweep_gaps.gaps(runs, at(600)), [])

    def test_e_negative_an_unread_log_with_a_40_minute_gap_fails(self):
        runs = [
            (1, DAY, job(11, at(0), at(5)), RuntimeError("gh api failed: 410")),  # any error -> None -> waiting
            (2, DAY, job(12, at(45), at(50)), job_log(NOTHING)),
        ]
        code, out, _ = run_main(runs, now=at(600))
        self.assertEqual(code, 1, out)
        self.assertIn("FAIL: run 1 ended 00:05:00 and the next robot run 2 started 40 min later.", out)
        self.assertEqual(sweep_gaps.gaps([{"id": 1, "start": at(0), "end": at(5), "log": None, "failed": False},
                                          {"id": 2, "start": at(45), "end": at(50), "log": NOTHING, "failed": False}],
                                         at(600))[0][4], 40)

    def test_f_step_log_reads_only_the_re_arm_step(self):
        text = job_log(ARMED, sweep_text=NOTHING)
        part = sweep_gaps.step_log(text)
        self.assertIsNotNone(part)
        self.assertIn("##[group]Run python3 scripts/ci/land.py rearm", part)
        self.assertIn(ARMED, part)
        self.assertNotIn(NOTHING, part)
        self.assertNotIn("Post job cleanup.", part)
        self.assertTrue(sweep_gaps.waiting({"log": part, "failed": False}))
        self.assertIsNone(sweep_gaps.step_log("2026-12-20T00:00:01Z ##[group]Run python3 scripts/ci/land.py sweep"))
        self.assertIsNone(sweep_gaps.step_log(None))

    def test_g_land_job_keeps_only_robot_jobs_that_armed(self):
        normal = job(11, at(0), at(5))
        self.assertIsNone(sweep_gaps.land_job([job(11, at(0), at(5), conclusion="skipped")]))
        self.assertIsNone(sweep_gaps.land_job([job(11, at(0), at(5), arm="skipped")]))  # a dry sweep
        self.assertIsNone(sweep_gaps.land_job([job(11, at(0), at(5), arm=None)]))  # before landing-train
        self.assertIs(sweep_gaps.land_job([normal]), normal)

    def test_h_no_next_run_yet_counts_to_now(self):
        runs = [(1, DAY, job(11, at(0), at(5)), job_log(ARMED))]
        code, out, _ = run_main(runs, now=at(25))
        self.assertEqual(code, 0, out)
        self.assertIn("1 ended 00:05:00, no next robot run yet: 20 min", out)
        self.assertIn("Longest gap: 20 min (run 1, no next robot run yet)", out)
        self.assertIn("PASS", out)

    def test_i_a_day_with_only_skipped_runs_exits_2(self):
        runs = [(1, DAY, job(11, at(0), at(5), conclusion="skipped"), None),
                (2, DAY, job(12, at(30), at(35), arm="skipped"), None)]
        code, out, fake = run_main(runs, now=at(600))
        self.assertEqual(code, 2, out)
        self.assertIn("No robot run left work waiting that day.", out)
        self.assertFalse([p for p in fake.paths if p.endswith("/logs")], "a skipped run's log is never read")

    def test_j_a_run_that_ended_in_error_is_never_skipped(self):
        runs = [
            (1, DAY, job(11, at(0), at(5), conclusion="failure", sweep="failure"), job_log(NOTHING)),
            (2, DAY, job(12, at(185), at(190)), job_log(NOTHING)),
        ]
        code, out, _ = run_main(runs, now=at(600))
        self.assertEqual(code, 1, out)
        self.assertIn("1 ended 00:05:00 next robot 2 at 03:05:00: 180 min", out)
        self.assertIn("FAIL: run 1 ended 00:05:00 and the next robot run 2 started 180 min later.", out)

    def test_j2_a_sweep_step_that_did_not_succeed_is_failed(self):
        runs = [(1, DAY, job(11, at(0), at(5), conclusion="success", sweep="skipped"), job_log(NOTHING)),
                (2, DAY, job(12, at(185), at(190)), job_log(NOTHING))]
        code, out, _ = run_main(runs, now=at(600))
        self.assertEqual(code, 1, out)

    def test_k_negative_the_same_run_not_failed_is_skipped(self):
        runs = [
            (1, DAY, job(11, at(0), at(5)), job_log(NOTHING)),
            (2, DAY, job(12, at(185), at(190)), job_log(NOTHING)),
        ]
        code, out, _ = run_main(runs, now=at(600))
        self.assertEqual(code, 2, out)
        self.assertNotIn("180 min", out)

    def test_a_run_still_going_is_a_next_start_only(self):
        runs = [{"id": 1, "start": at(0), "end": at(5), "log": ARMED, "failed": False},
                {"id": 2, "start": at(30), "end": None, "log": None, "failed": False}]
        self.assertEqual(sweep_gaps.gaps(runs, at(600)), [(1, at(5), 2, at(30), 25)])

    def test_minutes_round_up(self):
        runs = [{"id": 1, "start": at(0), "end": at(5), "log": ARMED, "failed": False},
                {"id": 2, "start": at(5) + timedelta(minutes=28, seconds=1), "end": at(40), "log": NOTHING,
                 "failed": False}]
        self.assertEqual(sweep_gaps.gaps(runs, at(600))[0][4], 29)

    def test_bad_day_argument(self):
        out = io.StringIO()
        with redirect_stdout(out):
            self.assertEqual(sweep_gaps.main(["20-12-2026"], gh=FakeGitHub([]), now=at(0)), 2)
        self.assertIn("usage", out.getvalue())

    def test_runs_list_reads_every_page(self):
        many = [(i, DAY, job(1000 + i, at(i), at(i), arm="skipped"), None) for i in range(1, 151)]
        fake = FakeGitHub(many)
        real_call = fake.__call__

        def paged(path):
            if "/actions/workflows/land.yml/runs?" in path:
                all_runs = real_call(path)["workflow_runs"]
                page = int(path.split("page=")[-1])
                return {"workflow_runs": all_runs[(page - 1) * 100:page * 100]}
            return real_call(path)
        sweep_gaps.read_runs(DAY, paged)
        self.assertTrue(any(f"created={DAY}&per_page=100&page=2" in p for p in fake.paths))
        self.assertEqual(len([p for p in fake.paths if p.endswith("/jobs")]), 150)


if __name__ == "__main__":
    unittest.main()
