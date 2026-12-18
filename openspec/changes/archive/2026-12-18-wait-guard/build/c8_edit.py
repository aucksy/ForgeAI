"""wait-guard (R-1073) edit script. Run from anywhere: python c8_edit.py <repo root> tests|code|log
All or nothing: every edit's old text must be in its file exactly once and its new text must not be there yet, and
every edit of the mode is checked in memory before any file is written. On a mismatch it stops with "STOP: ..."
naming the file and the text, and writes nothing (the plan no longer fits: paste it under "Open from build", stop)."""
import json
import os
import sys

ROOT, MODE = sys.argv[1], sys.argv[2]


def stop(msg):
    raise SystemExit("STOP: " + msg)


def apply(edits):
    """edits: [(rel, old, new)]. Checks every edit in memory first, then writes each changed file once."""
    texts = {}
    for rel, old, new in edits:
        if rel not in texts:
            with open(os.path.join(ROOT, rel), encoding="utf-8", newline="") as f:
                texts[rel] = f.read()
        text = texts[rel]
        if "\r\n" in text:  # a Windows checkout (core.autocrlf): match and write its line ends
            old, new = old.replace("\n", "\r\n"), new.replace("\n", "\r\n")
        if text.count(new):
            stop(f"{rel}: this edit is already in the file (run each mode once, on a clean checkout): {new[:90]!r}")
        n = text.count(old)
        if n != 1:
            stop(f"{rel}: expected the text once, found it {n} times: {old[:90]!r}")
        texts[rel] = text.replace(old, new)
    for rel, text in texts.items():
        with open(os.path.join(ROOT, rel), "w", encoding="utf-8", newline="") as f:
            f.write(text)
    for rel, _, _ in edits:
        print(f"edited {rel}")


# ------------------------------------------------------------------------------------------------ tests (task 1.2)
LAND_TESTS_ANCHOR = '''        self.assertIsNone(land.owed_hold([frow(1)], [frow(1)], "land/x", "fix\\n\\nFixes red: 4812345", self.LATE))
'''
LAND_TESTS = LAND_TESTS_ANCHOR + '''

class OwedLocksHoldOnlyWhatTheyTouch(unittest.TestCase):
    """wait-guard (R-1073, F406, 17 Dec 2026): an overdue lock holds only a land branch whose own files touch the area
    its fault comes back through. On 19 Dec 2026 the old rule would have held every waiting branch for TF-070/071."""
    LATE = "2026-12-19"
    PHONE_FILES = ("apps/mobile/src/app/a.tsx", "apps/dashboard/src/x.tsx", "apps/dashboard/e2e-live/support.mjs",
                   "apps/mobile/qa/uat-x.yaml", ".maestro/ios/ios-x.yaml", "apps/mobile/qa/run-device-qa.sh")
    OTHER_FILES = (["scripts/ci/land.py", "scripts/ci/test_land.py"], [".github/workflows/ci.yml"],
                   ["deploy/panel/worker.js"], ["docs/x.md", "docs/changes/R-1.json"], ["openspec/changes/x/tasks.md"],
                   [])

    def row(self, i=1, cause="flow-scroll", workflow="qa-device.yml"):
        return dict(frow(i, cause=cause), workflow=workflow)

    def hold(self, rows, paths, branch_rows=None):
        return land.owed_hold(rows, rows if branch_rows is None else branch_rows, "land/x", "m", self.LATE, paths)

    def test_a_phone_test_lock_holds_a_branch_that_changes_app_code_or_phone_tests(self):
        for p in self.PHONE_FILES:
            why = self.hold([self.row()], ["docs/x.md", p])
            self.assertIn("TF-001", why or "", p)
            self.assertIn("app code or phone tests", why)
            self.assertIn("2026-12-18", why)

    def test_a_phone_test_lock_lets_other_work_land(self):
        for paths in self.OTHER_FILES:
            self.assertIsNone(self.hold([self.row()], paths), paths)

    def test_the_phone_area_covers_every_folder_the_robot_runs_phone_tests_for(self):
        import test_faults as tf
        for d in land.PHONE_DIRS:
            self.assertTrue(tf.in_area("phone", d + "x.yaml"), d)

    def test_an_iphone_row_holds_both_phone_test_folders(self):
        r = self.row(cause="flow-timing", workflow="ios.yml")  # TF-119: its fix changed the iPhone and Android twins
        self.assertIsNotNone(self.hold([r], ["apps/mobile/qa/sub-inuse-close.yaml"]))
        self.assertIsNotNone(self.hold([r], [".maestro/ios/sub-ios-inuse-close.yaml"]))

    def test_a_unit_test_lock_holds_branches_that_change_app_server_or_test_code(self):
        r = self.row(cause="fixture-fixed-date", workflow="ci.yml")  # TF-097: pay.js read the clock, its test a date
        for p in ("deploy/panel/payBudget.test.mjs", "deploy/panel/pay.js", "apps/mobile/src/a.ts",
                  "apps/mobile/test/x.test.ts", "supabase/migrations/1.sql", "packages/x/y.ts", "tools/x.test.mjs"):
            self.assertIsNotNone(self.hold([r], [p]), p)
        for paths in (["scripts/ci/land.py", "scripts/ci/test_land.py"], [".github/workflows/ci.yml"], ["docs/x.md"],
                      ["openspec/changes/x/a.md"]):
            self.assertIsNone(self.hold([r], paths), paths)

    def test_a_card_lock_holds_branches_that_change_a_card(self):
        r = self.row(cause="card-paperwork", workflow="ios-release.yml")  # TF-099, TF-100
        self.assertIsNotNone(self.hold([r], ["docs/changes/R-1.json"]))
        self.assertIsNone(self.hold([r], ["scripts/ci/x.py"]))
        self.assertIsNone(self.hold([r], ["apps/mobile/src/a.ts"]))

    def test_a_checker_lock_holds_branches_that_change_checks(self):
        r = self.row(cause="checker-wrong-rule", workflow="ci.yml")
        for p in ("scripts/ci/tap_lint.py", ".github/workflows/ci.yml", "apps/mobile/qa/r705_narrow.py"):
            self.assertIsNotNone(self.hold([r], [p]), p)
        for paths in (["apps/mobile/src/a.ts"], ["docs/qa/test-faults.jsonl"], ["docs/x.md"]):
            self.assertIsNone(self.hold([r], paths), paths)

    def test_a_cause_with_no_area_still_holds_every_branch(self):
        for cause in ("lint-not-run-before-push", "doc-list-missing-row", "app-bug", "unknown"):
            self.assertIsNotNone(self.hold([self.row(cause=cause, workflow="ci.yml")], ["docs/notes.md"]), cause)

    def test_files_not_known_hold_as_the_old_rule(self):
        self.assertIsNotNone(land.owed_hold([self.row()], [self.row()], "land/x", "m", self.LATE, None))
        self.assertIsNotNone(land.owed_hold([self.row()], [self.row()], "land/x", "m", self.LATE))

    def test_only_the_rows_that_touch_the_branch_are_named(self):
        rows = [self.row(1), self.row(2, cause="card-paperwork", workflow="ios-release.yml")]
        why = self.hold(rows, ["apps/mobile/qa/u.yaml"])
        self.assertIn("TF-001", why)
        self.assertNotIn("TF-002", why)
        self.assertIn("1 fault-log lock", why)

    def test_building_any_overdue_lock_still_lands(self):
        rows = [self.row(1), self.row(2)]
        self.assertIsNone(self.hold(rows, ["apps/mobile/qa/u.yaml"], [dict(rows[0], lock="abc1234"), rows[1]]))

    def test_release_branches_and_red_main_fixes_still_land(self):
        p = ["apps/mobile/qa/u.yaml"]
        self.assertIsNone(land.owed_hold([self.row()], [self.row()], "land/release-0.86.0", "m", self.LATE, p))
        self.assertIsNone(land.owed_hold([self.row()], [self.row()], "land/x", "f\\n\\nFixes red: 4812345", self.LATE, p))

    def state_paths(self, diff_fails):
        """The files state() hands to owed_hold (the last argument), with git and the robot's reads faked."""
        from unittest import mock
        seen = {}

        def fake_git(*a, **k):
            if a and a[0] == "merge-base" and "--is-ancestor" not in a:
                return "b" * 40
            if a == ("diff", "--name-only", "b" * 40, "h" * 40):
                if diff_fails:
                    raise land.LandError("git diff failed")
                return "apps/mobile/qa/u.yaml\\ndocs/x.md"
            if a[:2] == ("diff", "--name-only"):
                return "apps/mobile/qa/u.yaml\\ndocs/x.md"
            return "1700000000" if "--format=%ct" in a else ""

        def fake_hold(*a, **k):
            seen["args"] = a
            return "held: test"

        green = [{"status": "completed", "conclusion": "success", "event": "push"}]
        none = {"key": None, "items": [], "results": {}, "verdict": "pass", "stale": []}
        with mock.patch.object(land, "git", fake_git), mock.patch.object(land, "git_ok", lambda *a, **k: True), \\
                mock.patch.object(land, "ci_runs", lambda *a, **k: green), \\
                mock.patch.object(land, "log_at", lambda *a, **k: []), \\
                mock.patch.object(land, "owed_hold", fake_hold), \\
                mock.patch.object(land, "phones_state", mock.Mock(return_value=none)):
            st = land.state("land/x", "h" * 40, "m" * 40, False, 1700000600)
        self.assertEqual(st["action"], "held")
        return seen["args"][-1]

    def test_state_hands_the_branch_own_files_to_the_hold(self):
        self.assertEqual(self.state_paths(False), ["apps/mobile/qa/u.yaml", "docs/x.md"])

    def test_a_failed_file_list_holds_as_the_old_rule(self):
        self.assertIsNone(self.state_paths(True))
'''

FAULTS_TESTS_ANCHOR = '''        self.assertFalse(tf.is_check_path("apps/mobile/src/app/index.tsx"))
'''
FAULTS_TESTS = FAULTS_TESTS_ANCHOR + '''

class LockAreas(unittest.TestCase):
    """wait-guard (R-1073, F406, 17 Dec 2026): an overdue lock holds only land branches that touch its area."""

    def r(self, cause, workflow):
        return dict(row(1, cause=cause), workflow=workflow)

    def test_phone_workflows_give_the_phone_area(self):
        for wf in ("qa-device.yml", "qa-journeys.yml", "ios.yml", "ios-release.yml"):
            self.assertEqual(tf.lock_area(self.r("flow-scroll", wf)), "phone", wf)

    def test_other_test_faults_give_the_tests_area(self):
        for c in ("fixture-fixed-date", "test-typecheck", "test-missing-native-stub", "outside-service-blip"):
            self.assertEqual(tf.lock_area(self.r(c, "ci.yml")), "tests", c)

    def test_cards_checks_and_causes_with_no_area(self):
        self.assertEqual(tf.lock_area(self.r("card-paperwork", "release-apk.yml")), "cards")
        for c in ("checker-reads-system-ui", "checker-wrong-rule", "whole-run-cancelled"):
            self.assertEqual(tf.lock_area(self.r(c, "ci.yml")), "checks", c)
        for c in ("lint-not-run-before-push", "doc-list-missing-row", "app-bug", "inherited-red", "cloud-machine",
                  "unknown"):
            self.assertEqual(tf.lock_area(self.r(c, "ci.yml")), "all", c)

    def test_every_scoped_cause_is_a_known_cause_and_every_area_has_a_name(self):
        self.assertEqual(set(tf.TEST_CAUSES) - set(tf.CAUSES), set())
        self.assertEqual(set(tf.CHECK_CAUSES) - set(tf.CAUSES), set())
        self.assertEqual(set(tf.AREA_NAMES), {"phone", "tests", "cards", "checks", "all"})

    def test_in_area_reads_one_file(self):
        yes = {"phone": ("apps/mobile/src/a.ts", "apps/dashboard/src/x.tsx", "apps/dashboard/e2e-live/s.mjs",
                         "apps/mobile/qa/a.yaml", ".maestro/ios/a.yaml"),
               "tests": ("apps/mobile/src/a.ts", "apps/hq/public/app.js", "deploy/panel/pay.js",
                         "supabase/migrations/1.sql", "packages/x/a.ts", "tools/x.test.mjs"),
               "cards": ("docs/changes/R-1.json",),
               "checks": ("scripts/ci/x.py", ".github/workflows/ci.yml", "apps/mobile/qa/r705_narrow.py"),
               "all": ("docs/x.md", "anything")}
        no = {"phone": ("deploy/panel/worker.js", "scripts/ci/land.py", "apps/hq/public/app.js", "docs/x.md"),
              "tests": ("scripts/ci/land.py", "scripts/ci/test_land.py", ".github/workflows/ci.yml", "docs/x.md",
                        "openspec/changes/x/tasks.md"),
              "cards": ("docs/x.md", "scripts/ci/x.py"),
              "checks": ("docs/qa/test-faults.jsonl", "apps/mobile/src/a.ts", "docs/x.md")}
        for area, paths in yes.items():
            for p in paths:
                self.assertTrue(tf.in_area(area, p), (area, p))
        for area, paths in no.items():
            for p in paths:
                self.assertFalse(tf.in_area(area, p), (area, p))

    def test_holds_reads_the_branch_files(self):
        ph = self.r("flow-timing", "ios.yml")
        self.assertTrue(tf.holds(ph, [".maestro/ios/a.yaml"]))
        self.assertTrue(tf.holds(ph, ["apps/mobile/src/a.ts"]))
        self.assertFalse(tf.holds(ph, ["scripts/ci/land.py", "docs/x.md"]))
        self.assertFalse(tf.holds(ph, []))
        self.assertTrue(tf.holds(self.r("app-bug", "ci.yml"), []))

    def test_report_says_which_branches_an_overdue_lock_holds(self):
        r = dict(row(1, date="2026-12-05", cause="flow-scroll"), workflow="qa-device.yml")
        lines = tf.report([r], today="2026-12-19")
        self.assertTrue(any("OVERDUE" in ln and "app code or phone tests" in ln for ln in lines), lines)
'''

# ------------------------------------------------------------------------------------------------ code (task 1.3)
AREAS_ANCHOR = '''def overdue(rows, today):
    """PURE. Rows whose lock is still owed after their due day."""
    return [r for r in rows if str(r.get("lock", "")).startswith("owed:") and owed_due(r) < today]
'''
AREAS = AREAS_ANCHOR + '''

# wait-guard (R-1073, F406 decision 39, 17 Dec 2026): an overdue lock holds only the land branches whose own files
# touch its area: the files its kind of fault comes back through. A phone test fault comes back when app code or a
# phone test changes (TF-084: a sheet got shorter; TF-071: a What's new entry pushed a link out), so its area is the
# folders the robot runs phone tests for (land.PHONE_DIRS) plus the journeys' own tests. A unit test fault comes back
# through app or server code or a JS test file (robot tests in scripts/ are checks: a fixed date in a panel test cannot
# come back through them); a card fault through cards; a checker fault through checks. A branch that changes
# none of those (scripts, workflows, docs, plans) cannot bring that fault back, and holding it only stopped the work
# that builds the locks (on 19 Dec 2026 every waiting land branch would have stopped for TF-070 and TF-071). A cause
# with no area here holds every branch, as before (the safe default).
PHONE_AREA = re.compile(r"^(apps/mobile/src/|apps/dashboard/src/|apps/dashboard/e2e-live/|apps/mobile/qa/|\\.maestro/)")
TESTS_AREA = re.compile(r"^(apps/|deploy/|packages/|supabase/)|(\\.test|\\.spec)\\.[cm]?[jt]sx?$")
PHONE_WORKFLOWS = ("qa-device.yml", "qa-journeys.yml", "ios.yml", "ios-release.yml")
TEST_CAUSES = ("flow-scroll", "flow-timing", "part-leans-on-earlier-part", "new-test-not-run-alone",
               "fixture-fixed-date", "test-expects-old-words", "test-missing-native-stub", "test-typecheck",
               "outside-service-blip")
CHECK_CAUSES = ("checker-reads-system-ui", "checker-wrong-rule", "whole-run-cancelled")
AREA_NAMES = {"phone": "app code or phone tests (apps/mobile/src/, apps/dashboard/src/, apps/dashboard/e2e-live/, "
                       "apps/mobile/qa/, .maestro/)",
              "tests": "app or server code or a JS test file (apps/, deploy/, packages/, supabase/, *.test.*, "
                       "*.spec.*)",
              "cards": "change cards (docs/changes/)",
              "checks": "checks (scripts/, .github/, apps/mobile/qa/, test files)",
              "all": "any file"}


def lock_area(r):
    """PURE. The area of this row's lock: a phone workflow's test fault "phone"; another test fault "tests"; card
    paperwork "cards"; a checker fault "checks"; any other cause "all" (every branch)."""
    cause = r.get("cause")
    if cause in TEST_CAUSES:
        return "phone" if r.get("workflow") in PHONE_WORKFLOWS else "tests"
    if cause == "card-paperwork":
        return "cards"
    if cause in CHECK_CAUSES:
        return "checks"
    return "all"


def in_area(area, path):
    """PURE. Whether one changed file is in an area."""
    if area == "phone":
        return bool(PHONE_AREA.search(path))
    if area == "tests":
        return bool(TESTS_AREA.search(path))
    if area == "cards":
        return path.startswith("docs/changes/")
    if area == "checks":
        return is_check_path(path)
    return True


def holds(r, paths):
    """PURE. Whether this overdue row holds a land branch whose own changed files are `paths`."""
    area = lock_area(r)
    return area == "all" or any(in_area(area, p) for p in paths or [])
'''

REPORT_OLD = '''                         + (" OVERDUE: the landing robot holds other work" if owed_due(r) < today else ""))
'''
REPORT_NEW = '''                         + (f" OVERDUE: the landing robot holds land branches that change "
                            f"{AREA_NAMES[lock_area(r)]}" if owed_due(r) < today else ""))
'''
OVERDUE_CMD_OLD = '''            print(f"OVERDUE: {r['id']} ({r['cause']}) lock {r['lock']} was due {owed_due(r)}")
'''
OVERDUE_CMD_NEW = '''            print(f"OVERDUE: {r['id']} ({r['cause']}) lock {r['lock']} was due {owed_due(r)}; it holds land branches "
                  f"that change {AREA_NAMES[lock_area(r)]}")
'''
FAULTS_COMMENT_OLD = '''# (land.py) holds other work until it is built. Rows logged before 11 Dec start their 7 days on 11 Dec.
'''
FAULTS_COMMENT_NEW = '''# (land.py) holds the land branches that touch its area (lock_area, wait-guard) until it is built. Rows logged before
# 11 Dec start their 7 days on 11 Dec.
'''

DOC_OLD = '''  a fault-log lock owed past 7 days    -> held (R-993): only a branch that builds an overdue lock, a release branch or
                                         a "Fixes red:" tip lands (owed_hold)
'''
DOC_NEW = '''  a fault-log lock owed past 7 days    -> held (R-993) when the branch's own files touch the lock's area (app code
                                         or phone tests; app or server code or JS test files; cards; checks; every
                                         file for other causes; wait-guard); a branch that builds an overdue lock, a
                                         release branch or a "Fixes red:" tip lands (owed_hold, test_faults.lock_area)
'''

HOLD_OLD = '''# R-993 (owner, 11 Dec 2026, "go with all 5 of your picks"): a fault-log lock may stay owed 7 days at most; after that
# the robot lands nothing else until it is built. A branch that builds one of the overdue locks (its log gives that row
# a lock commit) still lands, and so do release branches and red-main fixes ("Fixes red: <run>" on the tip).
FAULT_LOG = "docs/qa/test-faults.jsonl"
FIXES_RED_RE = re.compile(r"(?i)Fixes red:\\s*#?\\d+")


def owed_hold(main_rows, branch_rows, branch, tip_message, today):
    """None, or why this branch is held. PURE."""
    import test_faults as tf
    late = tf.overdue(main_rows, today)
    if not late or is_release_branch(branch) or FIXES_RED_RE.search(tip_message or ""):
        return None
    built = {r.get("id") for r in branch_rows if tf.SHA_RE.match(str(r.get("lock", "")))}
    if any(r["id"] in built for r in late):
        return None
    names = "; ".join(f"{r['id']} ({r['cause']}, owed by {r['lock'][5:]}, due {tf.owed_due(r)})" for r in late[:6])
    return (f"held: {len(late)} fault-log lock(s) owed past 7 days: {names}{' ...' if len(late) > 6 else ''}. "
            "Build one (the check, then its commit as the row's lock in docs/qa/test-faults.jsonl) on this branch or "
            "on its own land branch; this branch lands once none is overdue.")
'''
HOLD_NEW = '''# R-993 (owner, 11 Dec 2026, "go with all 5 of your picks"): a fault-log lock may stay owed 7 days at most; after that
# the robot holds the branches it touches until it is built. wait-guard (R-1073, F406 decision 39, 17 Dec 2026): an
# overdue lock holds only a branch whose own files touch its area (test_faults.lock_area: app code or phone tests;
# app or server code or JS test files; cards; checks; every file for other causes), so the work that builds locks
# keeps landing.
# A branch that builds one of the overdue locks (its log gives that row a lock commit) still lands, and so do release
# branches and red-main fixes ("Fixes red: <run>" on the tip).
FAULT_LOG = "docs/qa/test-faults.jsonl"
FIXES_RED_RE = re.compile(r"(?i)Fixes red:\\s*#?\\d+")


def owed_hold(main_rows, branch_rows, branch, tip_message, today, paths=None):
    """None, or why this branch is held. PURE. paths: the branch's own changed files (merge-base..head); None (not
    known) holds for every overdue lock, as before wait-guard."""
    import test_faults as tf
    late = tf.overdue(main_rows, today)
    if not late or is_release_branch(branch) or FIXES_RED_RE.search(tip_message or ""):
        return None
    built = {r.get("id") for r in branch_rows if tf.SHA_RE.match(str(r.get("lock", "")))}
    if any(r["id"] in built for r in late):
        return None
    if paths is not None:
        late = [r for r in late if tf.holds(r, paths)]
        if not late:
            return None
    names = "; ".join(f"{r['id']} ({r['cause']}, owed by {r['lock'][5:]}, due {tf.owed_due(r)}, holds branches that "
                      f"change {tf.AREA_NAMES[tf.lock_area(r)]})" for r in late[:6])
    return (f"held: {len(late)} fault-log lock(s) owed past 7 days touch this branch: {names}"
            f"{' ...' if len(late) > 6 else ''}. Build one (the check, then its commit as the row's lock in "
            "docs/qa/test-faults.jsonl) on this branch or on its own land branch; this branch lands once none that "
            "touches it is overdue.")
'''

STATE_OLD = '''        hold = owed_hold(log_at(main_sha), log_at(head), branch, git("log", "-1", "--format=%B", head, check=False),
                         tf.today_ist())
'''
STATE_NEW = '''        own_base = git("merge-base", main_sha, head, check=False)
        try:  # wait-guard: the branch's own files; not known (None) holds as before
            own = git("diff", "--name-only", own_base, head).splitlines() if own_base else None
        except LandError:
            own = None
        hold = owed_hold(log_at(main_sha), log_at(head), branch, git("log", "-1", "--format=%B", head, check=False),
                         tf.today_ist(), own)
'''

LANDING_OLD = '''due 7 days after its date (rows from before 11 Dec: 7 days after 11 Dec). Once one is overdue, the robot holds every
other land branch ("held: ... TF-nnn ...") until a branch builds an overdue lock (the check, plus its commit as the
row's lock). Release branches and a tip that says `Fixes red: <run>` still land. See what is due:
'''
LANDING_NEW = '''due 7 days after its date (rows from before 11 Dec: 7 days after 11 Dec). Once one is overdue, the robot holds each
land branch whose own files touch that lock's area ("held: ... TF-nnn ..."; wait-guard, 17 Dec 2026): a phone test
fault holds branches that change app code or phone tests (apps/mobile/src/, apps/dashboard/src/,
apps/dashboard/e2e-live/, apps/mobile/qa/, .maestro/); another test fault, branches that change apps/, deploy/,
packages/, supabase/ or a .test/.spec file; a card fault, branches that change docs/changes/; a checker fault,
branches that change checks; any other cause, every branch. It holds them until a branch builds that lock (the
check, plus its commit as the row's lock). Release branches and a tip that says `Fixes red: <run>` still land. See
what is due:
'''

# ------------------------------------------------------------------------------------------------ log (task 1.1)
# Locks already built, each named by its own commit (checked 17 Dec 2026: every commit is on main and changes a check;
# review.md says why TF-070 and TF-097 stay owed and why TF-085, an app bug, takes the app-bug lock).
FIXED_DATES = "Lock ad982cbdc (R-1050, 13 Dec): the fixed-dates guard flags a QA fixture holding calendar dates that no script shifts"
CARDS = ("Lock 1ced2e0fd (R-1050, 13 Dec): card_ready.py runs first in a release (scripts/release.py), so an unfinished "
         "card stops the release in seconds, before any build or upload.")
LOCKS = {
    "TF-087": ("owed:R-1043", "ad982cbdc", FIXED_DATES + " (qa-r951.csv), this fault's shape."),
    "TF-095": ("owed:R-1043", "ad982cbdc", FIXED_DATES + " (TF-087's shape); this run's U1014 part is TF-088's, whose "
               "lock stays owed there."),
    "TF-096": ("owed:R-1043", "ad982cbdc", FIXED_DATES + " (TF-087's shape); this run's U1014 and U439 b parts are "
               "TF-088's, whose lock stays owed there."),
    "TF-099": ("owed:R-1043", "1ced2e0fd", CARDS),
    "TF-100": ("owed:R-1043", "1ced2e0fd", CARDS),
    "TF-085": ("owed:R-1042", "n/a: app bug", "Lock n/a: this row is the app bug F345 (no test can lock an app bug). Its "
               "wrong tests stay owed in their own rows: U198 and U1014 try 1 in TF-084, and U1014 try 2 (a flow-scroll "
               "fault) in the same family as TF-101 and TF-114."),
}


def edit_log():
    rel = "docs/qa/test-faults.jsonl"
    p = os.path.join(ROOT, rel)
    with open(p, encoding="utf-8", newline="") as f:
        raw = f.read()
    eol = "\r\n" if "\r\n" in raw else "\n"
    lines = raw.split(eol)
    done = set()
    for i, line in enumerate(lines):
        if not line.strip():
            continue
        r = json.loads(line)
        if r.get("id") not in LOCKS:
            continue
        was, lock, note = LOCKS[r["id"]]
        if r.get("lock") != was:
            stop(f"{rel}: {r['id']} lock is {r.get('lock')!r}, expected {was!r}")
        if r["id"] in done:
            stop(f"{rel}: {r['id']} appears twice")
        r["lock"] = lock
        r["what"] = r["what"].rstrip() + " " + note + " (recorded 17 Dec 2026, wait-guard R-1073)"
        lines[i] = json.dumps(r, ensure_ascii=False)
        done.add(r["id"])
    missing = sorted(set(LOCKS) - done)
    if missing:
        stop(f"{rel}: rows not found: {missing}")
    with open(p, "w", encoding="utf-8", newline="") as f:
        f.write(eol.join(lines))
    print(f"edited {rel}: {len(done)} rows")


if MODE == "tests":
    apply([("scripts/ci/test_land.py", LAND_TESTS_ANCHOR, LAND_TESTS),
           ("scripts/ci/test_test_faults.py", FAULTS_TESTS_ANCHOR, FAULTS_TESTS)])
elif MODE == "code":
    apply([("scripts/ci/test_faults.py", AREAS_ANCHOR, AREAS),
           ("scripts/ci/test_faults.py", REPORT_OLD, REPORT_NEW),
           ("scripts/ci/test_faults.py", OVERDUE_CMD_OLD, OVERDUE_CMD_NEW),
           ("scripts/ci/test_faults.py", FAULTS_COMMENT_OLD, FAULTS_COMMENT_NEW),
           ("scripts/ci/land.py", DOC_OLD, DOC_NEW),
           ("scripts/ci/land.py", HOLD_OLD, HOLD_NEW),
           ("scripts/ci/land.py", STATE_OLD, STATE_NEW),
           ("docs/LANDING.md", LANDING_OLD, LANDING_NEW)])
elif MODE == "log":
    edit_log()
else:
    raise SystemExit("mode must be tests, code or log")
