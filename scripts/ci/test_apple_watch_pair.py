"""R-1166: the parts of apple_watch_pair.py that need no Mac, and the words of its three flows. Seconds, no network.

Run: python3 -m unittest discover -s scripts/ci -p 'test_apple_watch_pair.py'
"""
import json
import os
import re
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import apple_watch_pair as P  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
QA = ROOT / "apps" / "mobile" / "qa"
SRC = ROOT / "apps" / "mobile" / "src"
SCRIPT = (ROOT / "scripts/ci/apple_watch_pair.py").read_text(encoding="utf-8")
FLOWS = ["ios-aw-link", "ios-aw-rows", "ios-aw-both"]


def one(key, **more):
    return {"key": key, "weightKg": 60, "reps": 8, "isWarmup": False, "done": False, **more}


def workout(*sets):
    return {"startedAt": 1000, "workoutName": "Push",
            "exercises": [{"key": "e1", "name": "Bench Press (Barbell)", "exerciseId": "x", "sets": list(sets)}]}


def handled(key, answer="saved", **more):
    return {"id": "id-" + key, "set_key": key, "w": 60, "r": 8, "unit": "kg", "at": 5, "answer": answer, **more}


class Ticks(unittest.TestCase):
    before = workout(one("a"), one("b"), one("c"))

    def after(self, *done):
        return workout(*[one(k, done=True, doneAt=done.index(k) + 1) if k in done else one(k) for k in "abc"])

    def says(self, word, after, logged, rows, **rules):
        self.assertIn(word, " ".join(P.tick_problems(self.before, after, logged, rows, **rules)))

    def test_right(self):
        self.assertEqual(P.tick_problems(self.before, self.after("a", "b"), ["a", "b"], [handled("a"), handled("b")]), [])
        self.assertEqual(P.tick_problems(self.before, self.after("a"), ["a"], [handled("a", w=132.3, unit="lb")]), [])

    def test_a_lost_set(self):
        self.says("LOST", self.after("a"), ["a", "b"], [handled("a"), handled("b")])

    def test_handled_twice_or_never(self):
        self.says("handled 2 times", self.after("a"), ["a"], [handled("a"), handled("a")])
        self.says("handled 0 times", self.after("a"), ["a"], [])

    def test_a_tick_or_a_row_too_many(self):
        self.says("without a set of the watch", self.after("a", "b"), ["a"], [handled("a")])
        self.assertEqual(P.tick_problems(self.before, self.after("a", "b"), ["a"], [handled("a")], ignore=frozenset("b")), [])
        self.says("other rows", workout(*[one(k, done=k == "a") for k in "abcd"]), ["a"], [handled("a")])

    def test_wrong_order_numbers_and_answer(self):
        self.says("order", self.after("b", "a"), ["a", "b"], [handled("a"), handled("b")])
        self.says("9 reps", self.after("a"), ["a"], [handled("a", r=9)])
        self.says("61 kg", self.after("a"), ["a"], [handled("a", w=61)])
        self.says("kept", self.after("a"), ["a"], [handled("a", "kept")])
        # A ticked row with empty boxes, and other numbers than the ones typed on the iPhone.
        self.says("the row has None", workout(one("a", done=True, doneAt=1, weightKg=None), one("b"), one("c")), ["a"], [handled("a")])
        self.says("was typed as 8", workout(one("a", done=True, doneAt=1, reps=9), one("b"), one("c")), ["a"], [handled("a", r=9)])

    def test_the_row_as_it_is_read_out(self):
        w = workout(one("w", isWarmup=True), one("a"), one("d", setType="drop"), one("b"))
        self.assertEqual(P.spoken_row(w, "b"), "Bench Press .Barbell. set 2")
        self.assertTrue(re.fullmatch(P.spoken_row(w, "b"), "Bench Press (Barbell) set 2"))
        self.assertTrue(re.fullmatch(P.spoken_row(w, "w"), "Bench Press (Barbell) warm-up 1"))

    def test_the_workout_of_part_4(self):
        old = workout(one("a"), one("b"))
        new = P.two_row_workout(old, 2000)
        a, b = new["exercises"]
        self.assertEqual((a["name"], len(a["sets"]), len(b["sets"])), (P.ROW_A, 1, 30))
        self.assertEqual(P.ticked(new), {"aw_b_1"})
        self.assertEqual(len({s["key"] for _, s in P.rows_of(new)}), 31)
        self.assertEqual((a["restSec"], a["previousSets"], new["startedAt"]), (0, [], 1000))
        self.assertEqual(len(old["exercises"]), 1)

    def test_the_workout_of_part_5_has_a_rest_after_each_set(self):
        old = workout(one("a"), one("b"))
        new = P.with_rest(old, 2000)
        self.assertEqual([e["restSec"] for e in new["exercises"]], [P.REST_S, P.REST_S])
        self.assertEqual(P.ticked(new), {"aw_b_1"})
        self.assertNotIn(P.ROW_A, [e["name"] for e in old["exercises"]])

    def test_the_pages_of_the_watch(self):
        other = P.read_log("LINKTEST page set aw_b_2\nLINKTEST page rest 1798141234567\nLINKTEST pressed restPlus\n"
                           "LINKTEST page message Not saved\n")["other"]
        self.assertEqual((P.pages(other, "rest"), P.pages(other, "message")), (["1798141234567"], ["Not saved"]))
        self.assertIn("pressed restPlus", other)


class Logs(unittest.TestCase):
    text = ("LINKTEST session active=true reachable=true companion=true\nLINKTEST ping fast 0 reply\n"
            "LINKTEST ping sure 0 accepted\nLINKTEST ping end\nLINKTEST heard stored 900\nLINKTEST start 1\n"
            "LINKTEST logged s1 Bench Press, set 1\nLINKTEST waiting 1\nLINKTEST heard fast 950\n"
            "LINKTEST answer saved s1\nLINKTEST waiting 0\n")

    def test_read(self):
        log = P.read_log(self.text)
        self.assertEqual((log["logged"], log["answers"], log["waiting"]), (["s1"], [("saved", "s1")], 0))
        self.assertEqual(log["heard"], [("stored", 900), ("fast", 950)])
        # The set counts only when the line "waiting" behind it is there too.
        self.assertEqual((log["counted"], P.read_log("LINKTEST logged s1 Bench\n")["counted"]), (1, 0))

    def test_talk(self):
        self.assertTrue(P.talk(self.text, False)["yes"])
        start = "LINKTEST session active=true reachable=false companion=true\n"
        silent = P.talk(start + "LINKTEST ping fast 0 error 7007\n", False)
        self.assertTrue(silent["none"] and silent["started"])
        # The iPhone heard the watch, the watch heard nothing: that can be our code, so it is not "no messages".
        half = P.talk(start, True)
        self.assertFalse(half["none"] or half["yes"])
        self.assertFalse(P.talk("", False)["started"])

    def test_sizes(self):
        good = "".join(f"LINKTEST ping fast {n} reply\nLINKTEST ping sure {n} accepted\n" for n in (16384, 60000))
        good += "LINKTEST heard fast 60900\nLINKTEST heard sure 60900\n"
        self.assertTrue(P.size_answer(good).startswith("yes"))
        self.assertTrue(P.size_answer(good.replace("fast 60000 reply", "fast 60000 error 7009")).startswith("no"))
        self.assertTrue(P.size_answer(good.replace("sure 60900", "sure 900")).startswith("no"))

    def test_verdict(self):
        good = {p: ("PASS", "") for p in P.PARTS}
        self.assertEqual(P.verdict(good, False, [])[1], 0)
        self.assertEqual(P.verdict({**good, "3 away": ("FAIL", "LOST")}, False, [])[1], 1)
        self.assertEqual(P.verdict({"1 near": ("PASS", "")}, False, [])[1], 1)
        self.assertEqual(P.verdict(good, False, ["MettleUp-1.ips"])[1], 1)
        lines, code = P.verdict({"1 near": ("FAIL", "no next set")}, True, [])
        self.assertEqual(code, 0)
        self.assertTrue(all("NOT PROVEN - " + P.NO_TALK in ln for ln in lines))


class Devices(unittest.TestCase):
    def test_newest(self):
        def runtime(system, version, names, ok=True):
            return {"identifier": f"SimRuntime.{system}-{version.replace('.', '-')}", "version": version, "isAvailable": ok,
                    "supportedDeviceTypes": [{"name": n, "identifier": "type " + n} for n in names]}

        data = {"runtimes": [runtime("iOS", "26.2", ["iPhone 9", "iPhone 17 Pro Max", "iPhone 16 Pro Max"]),
                             runtime("iOS", "26.10", ["iPhone 17"]), runtime("iOS", "27.0", ["iPhone 18"], ok=False),
                             runtime("watchOS", "26.2", ["Apple Watch Series 10 (46mm)", "Apple Watch Series 9 (45mm)"])]}
        self.assertEqual(P.newest(data, "iOS", [r"iPhone \d+ Pro Max$", r"iPhone \d+( Pro)?$"]),
                         ("type iPhone 17", "SimRuntime.iOS-26-10"))
        self.assertEqual(P.newest(data, "watchOS", [r"Apple Watch Series \d+"])[0], "type Apple Watch Series 10 (46mm)")
        self.assertIsNone(P.newest(data, "tvOS", ["x"]))

    def test_pair_state(self):
        pairs = {"pairs": {"p": {"watch": {"udid": "W"}, "phone": {"udid": "P"}, "state": "(active, connected)"}}}
        self.assertEqual(P.pair_state(pairs, "W"), "(active, connected)")
        self.assertEqual(P.pair_state(pairs, "X"), "not paired")


class Database(unittest.TestCase):
    def test_read_saved_with_the_app_s_own_table(self):
        repo = (SRC / "tracker/services/appleWatch/watchSetsRepo.ts").read_text(encoding="utf-8")
        table = re.search(r"CREATE TABLE IF NOT EXISTS watch_sets \([^`]*\)", repo).group(0)
        self.assertIn(f"DRAFT_KEY = '{P.DRAFT_KEY}'", repo)
        with tempfile.TemporaryDirectory() as folder:
            file = Path(folder) / "a.db"
            db = sqlite3.connect(file)
            self.assertEqual(P.read_saved(file), (None, []))
            self.assertNotEqual(P.stamps([file]), P.stamps([Path(folder) / "b.db"]))
            db.execute("CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
            db.execute(table)
            db.execute("INSERT INTO meta VALUES (?, ?)", (P.DRAFT_KEY, json.dumps({"startedAt": 1})))
            db.execute("INSERT INTO watch_sets (id, set_key, answer) VALUES ('i', 's1', 'saved')")
            db.commit()
            draft, sets = P.read_saved(file)
            self.assertEqual((draft, sets[0]["set_key"], len(sets)), ({"startedAt": 1}, "s1", 1))
            db.execute("UPDATE meta SET value = ''")
            db.commit()
            db.close()
            self.assertIsNone(P.read_saved(file)[0])

    def test_file_names(self):
        self.assertIn("DB_NAME = 'forgeai.db'", (SRC / "db/index.ts").read_text(encoding="utf-8"))
        link = ROOT / "apps/mobile/modules/forge-rest/ios/Link/Sources/WatchLink"
        self.assertIn('"inbox.json"', (link / "Inbox.swift").read_text(encoding="utf-8"))
        self.assertIn('"outbox.json"', (link / "Outbox.swift").read_text(encoding="utf-8"))
        self.assertIn('"phone-state.json"', (link / "LinkEngine.swift").read_text(encoding="utf-8"))
        self.assertIn('"install-id.json"', (link / "InstallId.swift").read_text(encoding="utf-8"))
        self.assertIn('"sent-counter.json"', (link / "LinkSeq.swift").read_text(encoding="utf-8"))


class FakeFlow:
    def __init__(self, mac, name):
        self.mac, self.name = mac, name

    def reach(self, picture, limit, also):
        if self.name == "ios-aw-link":
            self.mac.write({**workout(*[one(k) for k in "abcdef"])}, [])
        else:
            self.mac.tick("aw_a_1")

    def finish(self, limit):
        self.mac.finished.append(self.name)

    def stop(self):
        pass


class FakeMac(P.Mac):
    """The steps of the four parts with pretend devices: a slip in them would else cost a cloud run on a Mac."""

    def __init__(self, folder, lose=None, talks=True, link=True, sleeps=False):
        super().__init__(folder / "MettleUp.app", folder / "out")
        self.phone, self.watch, self.lose, self.talks = "P", "W", lose, talks
        self.open = self.watch_open = self.slow = False
        self.told: list = []
        self.sleeps, self.asleep = sleeps, False  # no answers are written after the 20 sets, until the app is opened again
        self.queue, self.finished, self.at = [], [], 5000
        for app_id, name in ((P.PHONE_ID, "phone"), (P.WATCH_ID, "watch")):
            self.data[app_id] = folder / name
            (folder / name / "Documents" / "SQLite").mkdir(parents=True)
            (folder / name / "Library" / "Application Support" / "apple-watch-link").mkdir(parents=True)
        if link:
            (folder / "phone/Library/Application Support/apple-watch-link/install-id.json").write_text("{}")
        db = sqlite3.connect(self.database())
        db.execute("CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
        db.execute("CREATE TABLE watch_sets (id TEXT PRIMARY KEY, set_key TEXT, w REAL, r INTEGER, unit TEXT, at INTEGER, answer TEXT, handled_at INTEGER)")
        db.commit()
        db.close()

    def write(self, draft, sets):
        db = sqlite3.connect(self.database())
        db.execute("INSERT OR REPLACE INTO meta VALUES (?, ?)", (P.DRAFT_KEY, json.dumps(draft)))
        for h in sets:
            db.execute("INSERT INTO watch_sets VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                       [h[k] for k in ("id", "set_key", "w", "r", "unit", "at", "answer", "at")])
        db.commit()
        db.close()

    def tick(self, key, sets=()):
        draft, _ = self.saved()
        self.at += 1
        for _, row in P.rows_of(draft):
            if row["key"] == key:
                row.update(done=True, doneAt=self.at)
        self.write(draft, sets)

    def line(self, text):
        with open(self.data[P.WATCH_ID] / "Documents" / "link-test.log", "a", encoding="utf-8") as f:
            f.write(f"LINKTEST {text}\n")

    def outbox(self):
        return self.queue + self.told

    def watch_rows(self):
        return [s["key"] for _, s in P.rows_of(self.saved()[0]) if not s["done"]]

    def saved(self, keep=None):
        if self.slow:
            self.deliver(1)
        return super().saved(keep)

    def deliver(self, most=99):
        self.slow, slow = False, self.slow
        while self.open and self.talks and self.queue and most:
            most -= 1
            key = self.queue.pop(0)
            if key != self.lose:
                weight = next(s["weightKg"] for _, s in P.rows_of(self.saved()[0]) if s["key"] == key)
                self.tick(key, [handled(key, w=weight, at=self.at)])
                if key.startswith("aw_b"):
                    self.tick("aw_a_1")
            self.told.append(key)
        while self.watch_open and self.told and not self.asleep:
            self.line(f"answer saved {self.told.pop(0)}")
        self.slow = slow

    def sim(self, *args, **_):
        if args[0] == "shutdown" or args[:2] == ("terminate", "P"):
            self.open = False
        if args[:2] == ("terminate", "W"):
            self.watch_open = False
        return ""

    def open_app(self, udid, app_id, *args):
        if udid == "P":
            self.open = True
            return self.deliver()
        self.watch_open = True
        self.asleep = self.sleeps and args[1] == "logTwenty"
        self.slow = args[1] == "logTwenty"  # one set at each look, so that the two sides meet
        if args[1] in ("ping", "sizes"):
            self.line("session active=true reachable=true companion=true")
            self.line("ping fast 0 " + ("reply" if self.talks else "error 7007"))
            self.line("ping end")
        elif args[1] != "listen":
            draft = self.saved()[0]
            free = [s["key"] for _, s in P.rows_of(draft) if not s["done"] and s["key"] != "aw_a_1"] if self.talks else []
            for key in free[:{"logNext": 1, "logThree": 3, "logTwenty": 20}[args[1]]]:
                self.queue.append(key)
                self.line(f"logged {key} Bench Press, set 1")
                self.line(f"waiting {len(self.queue)}")
            if not free:
                self.line("no next set")
        if not self.slow:
            self.deliver()

    def flow(self, name, env):
        self.flow_now = FakeFlow(self, name)
        return self.flow_now

    def stream(self, udid, name):
        pass

    def pair_now(self):
        return "(active, disconnected)"

    def run_all(self):
        work = {"1 near": self.near, "2 closed": self.closed, "3 away": self.away, "4 both": self.both}
        self.hello()
        for name in P.PARTS:
            self.part(name, work[name])
        return self.finish()


class Parts(unittest.TestCase):
    def go(self, **how):
        import contextlib
        import io
        from unittest import mock
        clock = [1e9]

        def sleep(s):
            clock[0] += 10 * s  # fewer looks in a wait that must run out: the test stays short

        with tempfile.TemporaryDirectory() as folder, contextlib.redirect_stdout(io.StringIO()), \
                mock.patch.object(P.time, "sleep", sleep), mock.patch.object(P.time, "time", lambda: clock[0]), \
                mock.patch.dict(os.environ, {"GITHUB_STEP_SUMMARY": ""}):
            mac = FakeMac(Path(folder), **how)
            code = mac.run_all()
            return mac, code, (mac.out / "result.txt").read_text(encoding="utf-8")

    def test_all_right(self):
        mac, code, text = self.go()
        self.assertEqual(code, 0, text)
        self.assertEqual(mac.finished, ["ios-aw-link", "ios-aw-rows", "ios-aw-rows", "ios-aw-both"])

    def test_a_lost_set_is_red_and_the_other_parts_still_run(self):
        _, code, text = self.go(lose="d")
        self.assertEqual(code, 1)
        self.assertRegex(text, r"PART 3 away: FAIL.*LOST")
        self.assertIn("PART 4 both: PASS", text)

    def test_simulators_that_pass_no_message_are_not_red(self):
        _, code, text = self.go(talks=False)
        self.assertEqual(code, 0, text)
        self.assertIn(f"PROBE P3 no: {P.NO_TALK}", text)

    def test_silence_is_red_when_our_part_never_ran(self):
        _, code, text = self.go(talks=False, link=False)
        self.assertEqual(code, 1, text)
        self.assertIn("our part of the link did not run", text)

    def test_a_watch_app_that_sleeps_after_the_20_sets_is_not_red(self):
        _, code, text = self.go(sleeps=True)
        self.assertEqual(code, 0, text)

    def test_the_files_of_each_part_are_kept(self):
        with tempfile.TemporaryDirectory() as folder:
            mac = FakeMac(Path(folder))
            mac.write(workout(one("a")), [handled("a")])
            mac.keep_files("x")
            names = {f.name for f in (mac.out / "files" / "x").iterdir()}
            self.assertLessEqual({"saved.json", "forgeai.db", "iphone-install-id.json"}, names)
            self.assertEqual(P.read_saved(mac.out / "files" / "x" / "forgeai.db")[1][0]["set_key"], "a")


class Words(unittest.TestCase):
    """A word a flow looks for that is no longer in the app would make a cloud run red for nothing."""

    IN_APP = {
        "onboarding/components/WelcomeScreen.tsx": ["Load demo data instead", "Load demo data?", "Other ways to start"],
        "tracker/components/BodyPartCard.tsx": ["Start empty workout"],
        "app/session/active.tsx": ["Minimise workout. It keeps running."],
        "tracker/lib/upNext.ts": ["Resume workout"],
        "tracker/lib/inUse.ts": ["in use", "Back in ${remaining}", "I'm back"],
        "tracker/components/SetRow.tsx": ["`${who} complete. Tap to undo` : `Mark ${who} complete`", "${exName} ${which}",
                                          "`${typeName.toLowerCase()} ${label}`"],
    }

    def test_every_word_is_in_the_app(self):
        for file, words in self.IN_APP.items():
            text = (SRC / file).read_text(encoding="utf-8")
            for word in words:
                self.assertIn(word, text, file)

    def test_the_commands_of_the_watch_app(self):
        swift = (ROOT / "apps/mobile/targets/watch/LinkTestCommands.swift").read_text(encoding="utf-8")
        used = set(re.findall(r'(?:self\.command|self\.log_sets)\("(\w+)"', SCRIPT))
        self.assertEqual(used, {"ping", "listen", "logNext", "logThree", "logTwenty", "sizes"})
        for name in used:
            self.assertIn(f'case "{name}"', swift)

    def test_the_flows_have_their_files_and_pictures(self):
        for flow in FLOWS:
            text = (QA / f"{flow}.yaml").read_text(encoding="utf-8")
            self.assertNotRegex(text, r"(?m)^\s*clearState")
            for sub in re.findall(r"(?:runFlow|file): (\S+\.yaml)", text):
                self.assertTrue((QA / sub).is_file(), sub)
        reached = re.findall(r'reach\("([\w-]+)"', SCRIPT)
        self.assertEqual(reached, ["ios-aw-1-open", "ios-aw-4-before"])
        for flow, picture in zip(["ios-aw-link", "ios-aw-both"], reached):
            self.assertIn(f"takeScreenshot: {picture}\n", (QA / f"{flow}.yaml").read_text(encoding="utf-8"))

    def test_the_flows_pass_the_flow_lints(self):
        try:
            import yaml  # noqa: F401
        except ImportError:
            self.skipTest("no pyyaml on this machine; ci.yml's own lints read the flows")
        import button_names
        import flow_direction_lint
        import flow_fault_lint
        import flow_scroll_lint
        import tap_lint
        conf = flow_scroll_lint.load_screens_file()
        words, ids = flow_scroll_lint.scrolling_words(conf)
        lower, pinned = {w.lower(): w for w in words}, [str(p) for p in conf.get("pinned") or []]
        rows, labels, choices = flow_fault_lint.merged_rows(), button_names.named_labels(), tap_lint.choice_sides()
        found = []
        for flow in FLOWS:
            file = QA / f"{flow}.yaml"
            text = file.read_text(encoding="utf-8")
            found += [f.text() for f in flow_scroll_lint.flow_findings(file, words, ids, lower, pinned)]
            found += flow_fault_lint.flow_faults(text, file.name) + flow_fault_lint.merged_labels(text, file.name, rows)
            found += flow_direction_lint.findings_in(text, file.name)
            found += tap_lint.check_diff("".join([f"diff --git a/apps/mobile/qa/{file.name} b/apps/mobile/qa/{file.name}\n",
                                                  f"--- /dev/null\n+++ b/apps/mobile/qa/{file.name}\n@@ -0,0 +1 @@\n",
                                                  *[f"+{ln}\n" for ln in text.splitlines()]]),
                                         labels=labels, choices=choices)[0]
        self.assertEqual(found, [])


if __name__ == "__main__":
    unittest.main()
