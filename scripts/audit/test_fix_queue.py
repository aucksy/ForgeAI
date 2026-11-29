"""Tests for scripts/audit/fix_queue.py (R-668): the order rules, the card rules, the UI/UX yes flag and the
marker-only write into the tracker's Claude's tasks section. Run: python -m unittest discover -s scripts/audit -p 'test_fix_queue.py'
"""
import json
import os
import shutil
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, ".."))

import fix_queue  # noqa: E402

CRLF = "\r\n"
LF = chr(10)


def fam(fid, worst, cause, members, surface="phone", lane="full"):
    return {"id": fid, "worst": worst, "cause": cause, "surface": surface, "lane": lane, "findings": len(members),
            "master": "M01", "master_title": "x", "guard": "", "his_call": [], "files": []}


FAMS = [
    ("X-01", "S1", "Typed numbers are trusted as identity on the server, so strangers can take over sign-in.", ["fx1"], 2),
    ("X-02", "S1", "Releases are recorded as shipped without checking the store, so fixes reach members late.", ["fx2"], 1),
    ("X-03", "S1", "Test gyms on the live server are recognised by name.", ["fx3"], 1),
    ("Y-01", "S2", "Backups miss a table, so a restore loses data.", ["fy1"], 3),
    ("Y-02", "S2", "Screens show a wrong label after a failed read.", ["fy2"], 1),
    ("Y-03", "S2", "Erase misses stores on the server database.", ["fy3a", "fy3b"], 2),
    ("Z-01", "S3", "A button colour differs between screens.", ["fz1"], 1),
    ("Z-02", "S4", "Things drift over time.", ["fz2"], 1),
]

OBS = """# Owner observations

| Id | Area | His observation | Status |
|---|---|---|---|
| O-01 | Watch | Warm-up set data must sync between the phone and the watch. | Open |
| O-02 | Workout | Rep suggestions for isolation exercises are often wrong. | Open |
| O-03 | Sign-in | Explain why a first name is asked. | Open |
| O-04 | Admin | Member search in the admin panel. | Open |
| O-05 | Research | Research TLA+ for logic bugs. | Idea |
| O-06 | Sign-in | Bring back phone number sign-in. | Done (0.80.0) |
| O-07 | Watch | Watch display: steps on the left, heart rate on the right. | Open |
"""

INBOX = CRLF.join([
    "# Project Tracker",
    "",
    "## Claude's tasks",
    "What I do myself, in order.",
    "",
    "| Task | Status | Details |",
    "|---|---|---|",
    "| T5 An old task | Done | Finished. |",
    "| T7 Another task | Doing | Going. |",
    "---",
    "",
    "## Feature backlog",
    "",
    "### Member app",
    "| Feature | Status | Details | How it will work |",
    "|---|---|---|---|",
    "| F10 Watch: warm-up sets sync reliably with the phone | Planned | [Fix] Your list (O-01). | Weight and reps sync every time. |",
    "| F11 Better rep suggestions for isolation exercises | Planned | Your list (O-02). | Lower ranges. |",
    "| F12 Say why we ask a first name | Planned | Your list (O-03). | One line on the sign-in screen. |",
    "| F13 Member search in the admin panel | Planned | Your list (O-04). | A search box. |",
    "| F14 Watch: steps on the left, heart rate on the right | Planned | Your list (O-07). | New layout. |",
    "| F20 Admin app: the history cards cannot be tapped any more | Planned | [Fix] a REGRESSION (they used to open). | Find the change that broke the tap. |",
    "| F21 Member app: a paid shop order shows only Collected, never Paid | Planned | [Fix] a money display bug. | Show the paid state. |",
    "| F22 Active workout: KG and REPS boxes go thin after the phone turns | Planned | [Fix] Your gym note. | Boxes keep their size. |",
    "| F23 A brand new feature nobody reported | Planned | Your ask. | Build it. |",
    "| F24 Phone sign-in finds a member | Live | [Fix] Released. | Done. |",
    "| F25 Server keeps a backup copy of every table | Planned | [Fix] Your report: a restore lost data on the server database. | The backup job lists every table. |",
    "",
])

CARDS = [
    {"id": "R-1", "status": "done", "lane": "full", "title": "Test gyms marked at birth", "family": "X-03 test gyms by name",
     "findings": [], "touches": ["none"]},
    {"id": "R-2", "status": "done", "lane": "full", "title": "Erase part one", "family": "erase lists stores by hand",
     "findings": ["fy3a"], "touches": ["none"]},
    {"id": "R-3", "status": "active", "lane": "standard", "title": "Boxes keep their size", "family": "layout",
     "findings": ["F22"], "touches": ["screen"]},
    {"id": "R-4", "status": "active", "lane": "full", "title": "Active workout target numbers a coach would give",
     "family": "target numbers", "findings": ["1.1"], "touches": ["screen", "numbers"]},
    {"id": "R-5", "status": "active", "lane": "light", "title": "Audit pilot: method fixes, no app change",
     "family": "the audit could not see F22", "findings": [], "touches": ["none"]},
    {"id": "R-6", "status": "waiting", "lane": "full", "title": "Isolation rep ranges", "family": "reps",
     "findings": ["O-02"], "touches": ["numbers"]},
    {"id": "R-7", "status": "active", "lane": "standard", "title": "Erase part two",
     "family": "a queue for the slots, which is how X-01 slipped", "findings": ["fy3b"], "touches": ["words"]},
]


def make_repo(root):
    sm = os.path.join(root, "docs", "system-map")
    os.makedirs(sm)
    os.makedirs(os.path.join(root, "docs", "changes"))
    groups = [fam(f, w, c, m) for f, w, c, m, _ in FAMS]
    batches = [{"id": "B%02d" % i, "families": [f], "wave": wave, "lane": "full", "surface": "phone", "findings": 1,
                "files": [], "master": "M01"} for i, (f, _, _, _, wave) in enumerate(FAMS)]
    plan = {"made": "2026-11-27", "counts": {}, "full": groups, "batches": batches, "groups": groups}
    with open(os.path.join(sm, "FIX-PLAN.json"), "w", encoding="utf-8") as f:
        json.dump(plan, f)
    subs = [{"id": f, "members": m, "worst": w} for f, w, _, m, _ in FAMS]
    with open(os.path.join(sm, "FAMILIES.json"), "w", encoding="utf-8") as f:
        json.dump({"made": "x", "findings": 9, "sub_families": len(subs),
                   "masters": [{"id": "M01", "sub_families": subs}], "closed_owner_notes": {}}, f)
    with open(os.path.join(root, "docs", "OWNER-OBSERVATIONS.md"), "w", encoding="utf-8", newline="") as f:
        f.write(OBS)
    with open(os.path.join(root, "docs", "OWNER-INBOX.md"), "w", encoding="utf-8", newline="") as f:
        f.write(INBOX)
    for c in CARDS:
        with open(os.path.join(root, "docs", "changes", c["id"] + ".json"), "w", encoding="utf-8") as f:
            json.dump(c, f)
    with open(os.path.join(root, "docs", "changes", "_TEMPLATE.json"), "w", encoding="utf-8") as f:
        json.dump({"id": "R-000", "status": "active", "title": "template", "findings": ["F22"]}, f)


class Base(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.mkdtemp(prefix="fixq-")
        make_repo(self.root)
        self.q = fix_queue.build_queue(self.root)
        self.items = self.q["items"]
        self.by_key = {it["key"]: it for it in self.items}

    def tearDown(self):
        shutil.rmtree(self.root, ignore_errors=True)

    def rank(self, key):
        self.assertIn(key, self.by_key, "missing item %s; have %s" % (key, sorted(self.by_key)))
        return self.by_key[key]["rank"]


class TierOrder(Base):
    def test_tiers_never_go_backwards(self):
        tiers = [it["tier"] for it in self.items]
        self.assertEqual(tiers, sorted(tiers))
        self.assertEqual([it["rank"] for it in self.items], list(range(1, len(self.items) + 1)))

    def test_s1_first_in_wave_order(self):
        self.assertEqual([it["key"] for it in self.items[:2]], ["X-02", "X-01"])
        self.assertEqual({self.by_key[k]["tier"] for k in ("X-02", "X-01")}, {1})

    def test_owner_fix_rows_are_tier_2_regression_then_money_then_data(self):
        t2 = [it["key"] for it in self.items if it["tier"] == 2]
        self.assertEqual(t2[:2], ["F20", "F21"])
        self.assertLess(t2.index("F10"), t2.index("F22"))
        self.assertLess(t2.index("F25"), t2.index("F22"))
        self.assertNotIn("F23", self.by_key)  # a Planned row not marked [Fix] and not his O-row stays out
        self.assertNotIn("F24", self.by_key)  # Live is not open

    def test_o_row_joins_its_fix_row(self):
        self.assertIn("O-01", self.by_key["F10"]["sources"])
        self.assertNotIn("O-01", self.by_key)

    def test_screens_one_at_a_time_active_workout_first(self):
        t3 = [it for it in self.items if it["tier"] == 3]
        keys = [it["key"] for it in t3]
        for k in ("R-4", "F11", "F14", "F12"):
            self.assertIn(k, keys)
        self.assertEqual(self.by_key["F11"]["screen"], self.by_key["R-4"]["screen"])
        self.assertLess(max(keys.index("R-4"), keys.index("F11")), keys.index("F14"))
        self.assertLess(keys.index("F14"), keys.index("F12"))

    def test_s2_after_screens_in_wave_order(self):
        t4 = [it["key"] for it in self.items if it["tier"] == 4]
        self.assertEqual(t4, ["Y-02", "Y-03", "Y-01"])
        self.assertGreater(self.rank("Y-02"), max(it["rank"] for it in self.items if it["tier"] == 3))

    def test_features_then_ideas_then_polish(self):
        t5 = [it for it in self.items if it["tier"] == 5]
        groups = [it["group"] for it in t5]
        order = {"feature": 0, "idea": 1, "polish": 2}
        self.assertEqual(groups, sorted(groups, key=order.get))
        self.assertEqual(self.by_key["F13"]["group"], "feature")
        self.assertEqual(self.by_key["O-05"]["group"], "idea")
        polish = [it["key"] for it in t5 if it["group"] == "polish"]
        self.assertEqual(polish, ["Z-01", "Z-02"])


class Cards(Base):
    def test_done_card_that_names_a_family_closes_it(self):
        self.assertNotIn("X-03", self.by_key)
        self.assertIn("X-03", [c["key"] for c in self.q["closed"]])

    def test_partial_overlap_shows_the_card_but_stays_open(self):
        y3 = self.by_key["Y-03"]
        self.assertIn("R-2", [c["id"] for c in y3["cards"]])
        self.assertEqual(y3["status"], "To do")

    def test_active_card_means_doing(self):
        self.assertEqual(self.by_key["F22"]["status"], "Doing")
        self.assertEqual([c["id"] for c in self.by_key["F22"]["cards"]], ["R-3"])

    def test_waiting_card_means_waiting(self):
        self.assertEqual(self.by_key["F11"]["status"], "Waiting")

    def test_done_o_row_is_closed(self):
        self.assertNotIn("O-06", self.by_key)

    def test_tooling_card_is_unplaced_and_family_text_ids_do_not_attach(self):
        self.assertNotIn("R-5", self.by_key)
        self.assertIn("R-5", [u["key"] for u in self.q["unplaced"]])
        self.assertNotIn("R-5", [c["id"] for c in self.by_key["F22"]["cards"]])

    def test_family_id_mentioned_in_passing_attaches_nothing(self):
        self.assertNotIn("R-7", [c["id"] for c in self.by_key["X-01"]["cards"]])

    def test_active_card_holding_part_of_a_family_leaves_it_to_do(self):
        y3 = self.by_key["Y-03"]
        self.assertIn("R-7", [c["id"] for c in y3["cards"]])
        self.assertTrue(all(c["part"] for c in y3["cards"]))
        self.assertEqual(y3["status"], "To do")

    def test_template_is_ignored(self):
        self.assertNotIn("R-000", json.dumps(self.q))


class YesFlag(Base):
    def test_plumbing_only_is_not_flagged(self):
        self.assertFalse(self.by_key["X-02"]["waits_for_yes"])
        self.assertFalse(self.by_key["Y-01"]["waits_for_yes"])

    def test_ui_words_are_flagged(self):
        for k in ("Y-02", "Z-01", "F22", "F14", "F12", "R-4"):
            self.assertTrue(self.by_key[k]["waits_for_yes"], k)

    def test_open_card_that_touches_a_screen_flags_its_item(self):
        # Y-03's text is plumbing only; a card holding ALL its findings that touches the screen flags it.
        q = fix_queue.build_queue(self.root)
        self.assertFalse({x["key"]: x for x in q["items"]}["Y-03"]["waits_for_yes"])
        with open(os.path.join(self.root, "docs", "changes", "R-9.json"), "w", encoding="utf-8") as f:
            json.dump({"id": "R-9", "status": "active", "title": "Erase both", "family": "erase",
                       "findings": ["fy3a", "fy3b"], "touches": ["screen", "words"]}, f)
        y3 = {x["key"]: x for x in fix_queue.build_queue(self.root)["items"]}["Y-03"]
        self.assertTrue(y3["waits_for_yes"])
        self.assertEqual(y3["status"], "Doing")

    def test_title_decides_the_screen_before_details(self):
        self.assertEqual(fix_queue.screen_of("After WhatsApp the screen says checking", "admin panel too"), "signin")
        self.assertEqual(fix_queue.screen_of("", "", area="Watch"), "watch")

    def test_short_cause_keeps_its_harm(self):
        t = fix_queue.plain_title("The stop only blocks new saving; it does not remove what is already stored.")
        self.assertIn("does not remove", t)

    def test_his_features_and_ideas_are_always_flagged(self):
        self.assertTrue(self.by_key["F13"]["waits_for_yes"])
        self.assertTrue(self.by_key["O-05"]["waits_for_yes"])

    def test_unsure_is_flagged(self):
        self.assertTrue(self.by_key["Z-02"]["waits_for_yes"])

    def test_flag_function_directly(self):
        self.assertFalse(fix_queue.waits_for_yes("The server database keeps no backup of one table."))
        self.assertTrue(fix_queue.waits_for_yes("The rest time button must look like a button."))
        self.assertTrue(fix_queue.waits_for_yes("Something feels off."))
        # A screen showing a false fact or lost data is plumbing by the owner's rule; presence words do not flag.
        self.assertFalse(fix_queue.waits_for_yes("Releases are marked shipped too early, so release notes reach "
                                                 "members late; a check reads the store's live version."))
        self.assertFalse(fix_queue.waits_for_yes("The stop does not remove what is already stored or update the "
                                                 "status line."))
        self.assertTrue(fix_queue.waits_for_yes("Data is lost, and the fix adds a prompt that asks first."))


class Markers(Base):
    def test_one_marker_alone_stops_without_writing(self):
        path = os.path.join(self.root, "docs", "OWNER-INBOX.md")
        broken = INBOX.replace("| Task | Status | Details |", fix_queue.START + CRLF + "| Task | Status | Details |", 1)
        with open(path, "w", encoding="utf-8", newline="") as f:
            f.write(broken)
        with self.assertRaises(SystemExit):
            fix_queue.main(["--root", self.root, "--date", "2026-11-29"])
        with open(path, encoding="utf-8", newline="") as f:
            self.assertEqual(f.read(), broken)


class Outputs(Base):
    def run_main(self, top="4"):
        rc = fix_queue.main(["--root", self.root, "--top", top, "--date", "2026-11-29"])
        self.assertEqual(rc, 0)
        with open(os.path.join(self.root, "docs", "OWNER-INBOX.md"), encoding="utf-8", newline="") as f:
            return f.read()

    def test_files_written(self):
        self.run_main()
        sm = os.path.join(self.root, "docs", "system-map")
        with open(os.path.join(sm, "FIX-QUEUE.json"), encoding="utf-8") as f:
            data = json.load(f)
        self.assertEqual(len(data["items"]), len(self.items))
        self.assertIn("counts", data)
        with open(os.path.join(sm, "FIX-QUEUE.md"), encoding="utf-8") as f:
            md = f.read()
        for it in self.items:
            self.assertIn(it["title"], md)

    def test_inbox_only_between_markers_and_crlf_kept(self):
        text = self.run_main()
        self.assertIn(fix_queue.START, text)
        self.assertIn(fix_queue.END, text)
        a, b = text.index(fix_queue.START), text.index(fix_queue.END) + len(fix_queue.END) + 2 * len(CRLF)
        self.assertEqual(text[b - 4:b], CRLF + CRLF)  # the block ends with one blank line before the old table
        self.assertEqual(text[:a] + text[b:], INBOX)
        self.assertNotIn("\n", text.replace(CRLF, ""))
        self.assertLess(text.index("## Claude's tasks"), a)
        self.assertLess(b, text.index("| T5 An old task"))

    def test_rerun_is_stable_and_keeps_t_numbers(self):
        first = self.run_main()
        second = self.run_main()
        self.assertEqual(first, second)

    def test_page_parser_reads_the_rows(self):
        import owner_inbox_page as page  # scripts/owner_inbox_page.py
        text = self.run_main()
        rows = page.parse_mine(text.replace(CRLF, LF))  # the page reads the file in text mode
        mine = [r for r in rows if r["num"] not in (5, 7)]
        self.assertEqual(len(mine), 4)
        self.assertEqual([r["num"] for r in mine], [8, 9, 10, 11])  # next free T-numbers after T7
        for r in mine:
            self.assertIn(r["status"], ("Doing", "Blocked", "To do"))
        self.assertTrue(mine[0]["task"].startswith(self.items[0]["title"][:20]))
        fixed, added = page.ensure_tids(text.replace(CRLF, LF))
        self.assertEqual(added, 0)

    def test_top_changes_replace_only_the_block(self):
        self.run_main(top="4")
        text = self.run_main(top="2")
        import owner_inbox_page as page
        nums = sorted(r["num"] for r in page.parse_mine(text.replace(CRLF, LF)))
        self.assertEqual(nums, [5, 7, 8, 9])


if __name__ == "__main__":
    unittest.main()
