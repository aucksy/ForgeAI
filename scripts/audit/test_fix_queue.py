"""Tests for scripts/audit/fix_queue.py (R-668, R-706): the order rules (phone, watch, then the rest; inside each by
how often members meet the problem; rare, behind-the-scenes, then features last), the iPhone tag, the card rules,
the UI/UX yes flag and the marker-only write into the tracker's Claude's tasks section.
Run: python -m unittest discover -s scripts/audit -p 'test_fix_queue.py'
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


def fam(fid, worst, cause, members, surface="phone", lane="full", files=()):
    return {"id": fid, "worst": worst, "cause": cause, "surface": surface, "lane": lane, "findings": len(members),
            "master": "M01", "master_title": "x", "guard": "", "his_call": [], "files": list(files)}


FAMS = [
    ("X-01", "S1", "Typed numbers are trusted as identity on the server, so strangers can take over sign-in.", ["fx1"], 2),
    ("X-02", "S1", "Releases are recorded as shipped without checking the store, so fixes reach members late.", ["fx2"], 1),
    ("X-03", "S1", "Test gyms on the live server are recognised by name.", ["fx3"], 1),
    ("Y-01", "S2", "Backups miss a table, so a restore loses data.", ["fy1"], 3),
    ("Y-02", "S2", "Screens show a wrong label after a failed read.", ["fy2"], 1),
    ("Y-03", "S2", "Erase misses stores on the server database.", ["fy3a", "fy3b"], 2),
    ("Z-01", "S3", "A button colour differs between screens.", ["fz1"], 1),
    ("Z-02", "S4", "Things drift over time.", ["fz2"], 1),
    ("W-01", "S2", "Phone tests never open the rest timer, so a broken timer ships to members.", ["fw1"], 1),
    ("W-02", "S3", "The rest timer bar jumps when a set is ticked.", ["fw2"], 1),
    ("W-03", "S3", "The set row label sits under the kg box.", ["fw3"], 1),
    ("W-04", "S3", "The progress chart legend covers the dates.", ["fw4"], 1),
]
SHARED = ["apps/mobile/src/tracker/components/Set%d.tsx" % i for i in range(4)]
FILES = {
    "W-02": ["apps/mobile/android/app/src/main/java/com/x/RestService.kt",
             "apps/mobile/src/tracker/components/RestBar.tsx"],  # half Android-only: redo
    "W-03": SHARED + ["apps/mobile/android/app/src/main/java/com/x/SetRow.kt"],  # one Android file of five: check
    "W-04": ["apps/mobile/src/components/charts/Legend.tsx"],  # a PARITY file the iPhone has not done: check
}
PARITY_YAML = LF.join([
    "features:",
    "  - id: charts",
    "    ios: todo",
    "    covers:",
    "      files: [src/components/charts/Legend.tsx]",
    "  - id: rest-bar",
    "    ios: done",
    "    covers:",
    "      files: [src/tracker/components/RestBar.tsx]",
    "",
])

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
     "findings": ["O-02"], "touches": ["numbers"], "waits_for_him": "Q1: 8-12 or 10-15 for isolation moves?"},
    {"id": "R-7", "status": "active", "lane": "standard", "title": "Erase part two",
     "family": "a queue for the slots, which is how X-01 slipped", "findings": ["fy3b"], "touches": ["words"]},
]


def make_repo(root):
    sm = os.path.join(root, "docs", "system-map")
    os.makedirs(sm)
    os.makedirs(os.path.join(root, "docs", "changes"))
    os.makedirs(os.path.join(root, "docs", "ios"))
    with open(os.path.join(root, "docs", "ios", "PARITY.yaml"), "w", encoding="utf-8", newline="") as f:
        f.write(PARITY_YAML)
    groups = [fam(f, w, c, m, files=FILES.get(f, ())) for f, w, c, m, _ in FAMS]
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


class Order(Base):
    """R-706: phone, watch, then the rest; inside each by how often members meet it; rare, behind, features last."""

    def test_ranks_are_one_to_n_and_sections_never_go_backwards(self):
        self.assertEqual([it["rank"] for it in self.items], list(range(1, len(self.items) + 1)))
        secs = [it["section"] for it in self.items]
        self.assertEqual(secs, sorted(secs))

    def test_phone_then_watch_then_the_rest_inside_each_section(self):
        for sec in set(it["section"] for it in self.items):
            surf = [fix_queue.SURFACE_RANK[it["surface"]] for it in self.items if it["section"] == sec]
            self.assertEqual(surf, sorted(surf), sec)
        self.assertEqual(self.by_key["F10"]["surface"], "watch")
        self.assertEqual(self.by_key["F20"]["surface"], "admin")
        self.assertEqual(self.by_key["F25"]["surface"], "server")
        self.assertLess(self.rank("F22"), self.rank("F10"))
        self.assertLess(self.rank("F14"), self.rank("F20"))

    def test_s1_tops_the_phone_whatever_its_path(self):
        # X-02 is behind-the-scenes and X-01 is setup, but S1 danger stays at the top, in wave order.
        self.assertEqual([it["key"] for it in self.items[:2]], ["X-02", "X-01"])
        self.assertEqual(self.by_key["X-02"]["likelihood"], "behind")
        self.assertEqual(self.by_key["X-02"]["section"], 0)

    def test_every_workout_then_weekly_then_setup_then_unclear(self):
        rank = {"every": 0, "weekly": 1, "setup": 2, "unclear": 3}
        phone = [it for it in self.items if it["section"] == 0 and it["surface"] == "phone" and it.get("severity") != "S1"]
        bands = [rank[it["likelihood"]] for it in phone]
        self.assertEqual(bands, sorted(bands))
        # How often beats how much it hurts: an S3 on the rest timer comes before his broken shop order.
        self.assertEqual(self.by_key["W-02"]["likelihood"], "every")
        self.assertEqual(self.by_key["F21"]["likelihood"], "weekly")
        self.assertLess(self.rank("W-02"), self.rank("F21"))
        self.assertLess(self.rank("Y-01"), self.rank("F12"))
        self.assertEqual(self.by_key["F12"]["likelihood"], "setup")

    def test_inside_a_band_his_broken_find_before_s2_before_his_find_before_s3(self):
        every = [it["key"] for it in self.items if it["section"] == 0 and it["surface"] == "phone"
                 and it["likelihood"] == "every"]
        self.assertLess(every.index("F22"), every.index("F11"))
        self.assertLess(every.index("F11"), every.index("W-02"))

    def test_rare_after_members_meet_then_behind_then_features_and_ideas(self):
        self.assertEqual(self.by_key["Y-02"]["likelihood"], "rare")  # "after a failed read"
        self.assertEqual(self.by_key["Y-02"]["section"], 1)
        self.assertGreater(self.rank("Y-02"), max(it["rank"] for it in self.items if it["section"] == 0))
        self.assertEqual(self.by_key["W-01"]["likelihood"], "behind")  # "Phone tests never..."
        self.assertEqual(self.by_key["W-01"]["section"], 2)
        self.assertGreater(self.rank("W-01"), self.rank("Y-02"))
        self.assertEqual([it["key"] for it in self.items[-2:]], ["F13", "O-05"])
        self.assertEqual(self.by_key["F13"]["group"], "feature")
        self.assertEqual(self.by_key["O-05"]["group"], "idea")

    def test_owner_rows_join_and_stay_out_when_not_open(self):
        self.assertIn("O-01", self.by_key["F10"]["sources"])
        self.assertNotIn("O-01", self.by_key)
        self.assertNotIn("F23", self.by_key)  # a Planned row not marked [Fix] and not his O-row stays out
        self.assertNotIn("F24", self.by_key)  # Live is not open

    def test_screens_come_from_words_then_files(self):
        self.assertEqual(self.by_key["W-02"]["screen_name"], "Active workout")
        self.assertEqual(self.by_key["F21"]["screen_name"], "Gym tab and shop")
        self.assertEqual(self.by_key["W-04"]["screen_name"], "Profile, history and progress")
        self.assertEqual(fix_queue.screen_rule_of("phone", ("A box looks odd",), ["apps/mobile/src/app/session/x.tsx"]),
                         "active")
        self.assertEqual(fix_queue.screen_rule_of("phone", ("A box looks odd",), []), "many")
        self.assertEqual(fix_queue.screen_rule_of("admin", ("x",), [], raw_surface="hq"), "hq")

    def test_in_progress_and_waiting_get_no_next_number(self):
        for k in ("F22", "R-4", "F11"):
            self.assertIsNone(self.by_key[k]["next"], k)
        self.assertEqual(self.by_key["F22"]["state"], "in progress")
        todo = [it for it in self.items if it["status"] == "To do"]
        self.assertEqual([it["next"] for it in todo], list(range(1, len(todo) + 1)))
        self.assertEqual(self.q["counts"]["to_fix"], len(todo))

    def test_small_fixes_on_one_screen_sit_together(self):
        def it(key, small, screen, status="To do"):
            return {"key": key, "small": small, "status": status, "section": 0, "surface": "phone",
                    "screen_key": screen}
        rows = [it("a", True, "active"), it("b", False, "active"), it("c", True, "finish"),
                it("d", True, "active"), it("e", True, "active", "Doing")]
        self.assertEqual([x["key"] for x in fix_queue.batch_small(rows)], ["a", "d", "b", "c", "e"])

    def test_batching_never_crosses_a_band_or_a_catch_all_row(self):
        def it(key, screen, band):
            return {"key": key, "small": True, "status": "To do", "section": 0, "surface": "phone",
                    "screen_key": screen, "band": band}
        rows = [it("a", "many", "every"), it("b", "active", "every"), it("c", "many", "every"),
                it("d", "active", "weekly")]
        self.assertEqual([x["key"] for x in fix_queue.batch_small(rows)], ["a", "b", "c", "d"])

    def test_harm_order_inside_each_band(self):
        harm = {v: k for k, v in fix_queue.HARM_NAME.items()}
        harm["a change card already open"] = 3
        groups = {}
        for it in self.items:
            if it["section"] == 0 and it.get("severity") != "S1":
                groups.setdefault((it["surface"], it["likelihood"]), []).append(harm[it["harm"]])
        for g, hs in groups.items():
            self.assertEqual(hs, sorted(hs), g)

    def test_a_card_on_its_own_is_not_his_find(self):
        self.assertEqual(self.by_key["R-4"]["kind"], "card")
        self.assertEqual(self.by_key["R-4"]["harm"], "a change card already open")
        self.assertEqual(self.by_key["F12"]["harm"], "your find")

    def test_a_find_naming_a_phone_screen_stays_on_the_phone(self):
        self.assertEqual(fix_queue.surface_of("fix", "", 'Shop: "Place order" can spin for good',
                                              'Shop: "Place order" can spin, on a server older than 0020', "other"),
                         "phone")
        self.assertEqual(fix_queue.surface_of("fix", "", "Admin app: the shop orders list is slow",
                                              "the admin panel", "other"), "admin")


class Likelihood(unittest.TestCase):
    def band(self, text, surface="phone"):
        return fix_queue.likelihood_of(text, surface)[0]

    def test_the_table(self):
        self.assertEqual(self.band("The rest timer stops when the screen dims."), "every")
        self.assertEqual(self.band("The history list skips a day."), "weekly")
        self.assertEqual(self.band("The sign-in screen hides the first name box."), "setup")
        self.assertEqual(self.band("A box looks odd."), "unclear")

    def test_rare_beats_the_workout_path(self):
        self.assertEqual(self.band("The rest timer covers the kg box with the largest text."), "rare")

    def test_behind_subject_beats_rare_and_only_the_head_counts(self):
        self.assertEqual(self.band("Phone tests never run with the largest text."), "behind")
        self.assertEqual(self.band("The weekly summary of members is never written down anywhere."), "behind")
        # What it leads to does not make it behind the scenes.
        self.assertEqual(self.band("The rest timer ends early, so the release checks miss it."), "every")

    def test_a_rare_word_in_brackets_or_a_failure_as_the_result_is_not_rare(self):
        self.assertEqual(self.band("The rest timer resets (after a restart or offline) between sets."), "every")
        self.assertNotEqual(self.band("Paid limits have no early warning, so the first sign is a failure."), "rare")
        self.assertEqual(self.band("When a read fails, the screen shows zero."), "rare")
        self.assertEqual(self.band("Text is sized in fixed pixels, so it ignores the bigger text setting."), "rare")

    def test_sign_in_screen_words_are_setup_before_weekly(self):
        t = "After WhatsApp the screen says checking, not send the message"
        self.assertEqual(fix_queue.likelihood_of(t, "phone", screen="signin")[0], "setup")
        self.assertEqual(fix_queue.likelihood_of(t, "phone")[0], "weekly")

    def test_desk_words_are_every_day_only_on_the_admin_app(self):
        self.assertEqual(self.band("The desk list hides yesterday's check-ins.", "admin"), "every")
        self.assertNotEqual(self.band("The desk list hides yesterday's check-ins.", "phone"), "every")

    def test_watch_items_default_to_every_workout(self):
        self.assertEqual(self.band("The face looks dull.", "watch"), "every")
        self.assertEqual(self.band("The face looks dull.", "phone"), "unclear")


class IPhone(Base):
    def tag(self, surface, text, files=(), parity=None):
        return fix_queue.iphone_of(surface, text, list(files), parity or {})[0]

    def test_from_the_files_the_fix_touches(self):
        self.assertEqual(self.by_key["W-02"]["iphone"], "redo")   # half its code is Android-only
        self.assertEqual(self.by_key["W-03"]["iphone"], "check")  # one Android file among shared ones
        self.assertIn("mostly shared", self.by_key["W-03"]["iphone_why"])
        self.assertEqual(self.by_key["W-04"]["iphone"], "check")  # PARITY: the iPhone has not done this feature
        self.assertIn("charts", self.by_key["W-04"]["iphone_why"])
        self.assertEqual(self.by_key["W-01"]["iphone"], "shared")

    def test_watch_is_always_redo(self):
        for k in ("F10", "F14"):
            self.assertEqual(self.by_key[k]["iphone"], "redo", k)

    def test_from_the_words(self):
        self.assertEqual(self.tag("phone", "Health Connect misses a workout."), "redo")
        self.assertEqual(self.tag("phone", "The back button skips the finish screen."), "redo")
        self.assertEqual(self.tag("phone", "The list jumps while you scroll."), "check")
        self.assertEqual(self.tag("phone", "A label says the wrong thing."), "shared")
        self.assertEqual(self.tag("admin", "The panel shows the wrong total."), "shared")
        self.assertEqual(self.tag("admin", "HQ counts iPhone members as Android."), "check")

    def test_known_files_beat_words(self):
        self.assertEqual(self.tag("phone", "The watch copy is not wiped.", SHARED), "shared")
        self.assertEqual(self.tag("phone", "The watch copy is not wiped.", SHARED + FILES["W-03"][-1:]), "check")
        self.assertEqual(self.tag("phone", "The watch copy is not wiped."), "redo")  # no files: the words decide

    def test_brackets_do_not_pick_the_screen(self):
        self.assertEqual(fix_queue.screen_rule_of(
            "phone", ("Progress maths ignore the real training span (join date, pauses)",), []), "profile")

    def test_done_parity_feature_is_not_a_check(self):
        parity = fix_queue.parse_parity(self.root)
        self.assertIn("apps/mobile/src/components/charts/Legend.tsx", parity)
        self.assertNotIn("apps/mobile/src/tracker/components/RestBar.tsx", parity)

    def test_counts_add_up(self):
        c = self.q["counts"]["iphone"]
        self.assertEqual(sum(c.values()), len(self.items))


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


class WhereCards(Base):
    """R-981 (owner, 11 Dec 2026): 'waiting' means waits for him only with a waits_for_him line; a waiting card that
    is live or built closes its item (Live or Waiting for release); partly built = in progress; parked = to fix."""

    def rebuild(self, where):
        self.q = fix_queue.build_queue(self.root, where=where)
        self.by_key = {it["key"]: it for it in self.q["items"]}
        self.closed = {c["key"]: c for c in self.q["closed"]}

    def write_card(self, card):
        with open(os.path.join(self.root, "docs", "changes", card["id"] + ".json"), "w", encoding="utf-8") as f:
            json.dump(card, f)

    GATES = {g + "_x": {"done": True} for g in ("G4", "G5", "G6")}

    def test_active_card_that_is_built_and_proven_is_finished(self):
        """26 Dec 2026: 88 cards had all their gates done and stood as "being fixed", because nobody closed the paper."""
        self.assertNotIn("R-3", fix_queue.card_where(self.root, fix_queue.load_cards(self.root)))  # still in build
        self.write_card(dict(CARDS[2], gates=self.GATES))
        self.assertIn("R-3", fix_queue.card_where(self.root, fix_queue.load_cards(self.root)))
        self.rebuild({"R-3": ("release", "not live yet: phone app")})
        self.assertEqual(self.closed["F22"]["where"], "release")
        self.assertNotIn("F22", self.by_key)

    def test_a_card_not_started_keeps_the_group_open(self):
        self.write_card(dict(CARDS[0], id="R-8", family="X-01 typed numbers"))
        self.rebuild({"R-8": ("live", "live")})
        self.assertIn("X-01", self.closed)
        self.write_card(dict(CARDS[0], id="R-9", family="X-01 the rest", status="waiting"))
        self.rebuild({"R-8": ("live", "live"), "R-9": ("none", "no code yet")})
        self.assertNotIn("X-01", self.closed)
        self.assertTrue(self.by_key["X-01"]["part_done"])

    def test_the_source_line_of_the_plan_names_what_a_card_repairs(self):
        d = os.path.join(self.root, "openspec", "changes", "archive", "2026-12-24-typed-numbers")
        os.makedirs(d)
        with open(os.path.join(d, "proposal.md"), "w", encoding="utf-8") as f:
            f.write("X-02 is out of scope.\nSource: audit row X-01, FN-A1-phone-01 and FN-A1-phone-02 in part\n")
        self.assertEqual(fix_queue.plan_source(self.root, ["openspec/changes/typed-numbers"]),
                         ({"FN-A1-phone-01"}, {"X-01"}))
        self.write_card(dict(CARDS[0], id="R-8", family="typed", findings=["openspec/changes/typed-numbers"],
                             touches=["screen"]))
        self.rebuild({"R-8": ("live", "live")})
        self.assertTrue(self.by_key["X-01"]["part_done"])
        self.assertFalse(self.by_key["X-02"]["part_done"])
        self.assertIn("R-8", self.closed)  # and it stays a fix of its own

    def test_no_answer_from_git_stops_the_count(self):
        """24 Dec 2026: git gave up after 2 minutes, and the table said 9 live."""
        real = fix_queue._git
        fix_queue._git = lambda root, *a, **k: "abc" if a[0] == "rev-parse" else ""
        try:
            with self.assertRaises(SystemExit):
                fix_queue.card_commits(self.root)
        finally:
            fix_queue._git = real

    def test_history_has_one_line_a_day_and_keeps_the_marked_one(self):
        q = {"items": [{"key": "A-01"}, {"key": "F1"}], "closed": [{"key": "A-02"}]}
        old = [{"at": "2026-12-25", "finished": 0}, {"at": "2026-12-26 07:00", "finished": 0},
               {"at": "2026-12-26 06:00", "finished": 0, "keep": "start"}]
        got = fix_queue.with_history(old, q, "2026-12-26 08:30")
        self.assertEqual([x["at"] for x in got], ["2026-12-25", "2026-12-26 06:00", "2026-12-26 08:30"])
        self.assertEqual(got[-1], {"at": "2026-12-26 08:30", "found": 3, "finished": 1, "groups": 2,
                                   "groups_finished": 1})

    def test_waiting_card_without_a_question_is_not_waiting_for_him(self):
        self.write_card(dict(CARDS[5], waits_for_him=""))
        self.rebuild({"R-6": ("none", "no code yet")})
        self.assertEqual(self.by_key["F11"]["status"], "To do")
        self.assertEqual(self.q["counts"]["waiting"], 0)

    def test_live_waiting_card_closes_its_item_as_live(self):
        self.write_card(dict(CARDS[5], waits_for_him=""))
        self.rebuild({"R-6": ("live", "live: phone app v0.81.0")})
        self.assertNotIn("F11", self.by_key)
        self.assertEqual(self.closed["F11"]["where"], "live")
        self.assertIn("v0.81.0", self.closed["F11"]["why"])

    def test_built_waiting_card_closes_its_item_as_waiting_for_release(self):
        self.write_card(dict(CARDS[5], waits_for_him=""))
        self.rebuild({"R-6": ("release", "not live yet: phone app")})
        self.assertNotIn("F11", self.by_key)
        self.assertEqual(self.closed["F11"]["where"], "release")
        self.assertEqual(self.q["counts"]["closed_release"], 1 + sum(
            1 for c in self.q["closed"] if c["key"] != "F11" and c["where"] == "release"))

    def test_partly_built_waiting_card_is_in_progress(self):
        self.write_card(dict(CARDS[5], waits_for_him=""))
        self.rebuild({"R-6": ("building", "built, proof not finished")})
        self.assertEqual(self.by_key["F11"]["status"], "Doing")

    def test_done_card_not_live_closes_as_waiting_for_release(self):
        self.rebuild({"R-1": ("release", "not live yet: admin panel")})
        self.assertEqual(self.closed["X-03"]["where"], "release")

    def test_question_wins(self):
        self.rebuild(None)
        self.assertEqual(self.by_key["F11"]["status"], "Waiting")
        self.assertEqual(self.by_key["F11"]["state"], "waits for you")

    def test_waits_for_him_list_file(self):
        self.write_card(dict(CARDS[5], waits_for_him=""))
        os.makedirs(os.path.join(self.root, "docs", "release"), exist_ok=True)
        with open(os.path.join(self.root, "docs", "release", "waits-for-him.json"), "w", encoding="utf-8") as f:
            json.dump({"cards": {"R-6": "his go"}}, f)
        self.rebuild(None)
        self.assertEqual(self.by_key["F11"]["status"], "Waiting")

    def test_parts_of_the_product(self):
        self.assertEqual(fix_queue.part_of("apps/mobile/android/wear/src/x.kt"), "watch")
        self.assertEqual(fix_queue.part_of("apps/mobile/src/x.ts"), "phone")
        self.assertEqual(fix_queue.part_of("packages/shared/x.ts"), "phone")
        self.assertEqual(fix_queue.part_of("apps/mobile/ios/Podfile"), "main")
        self.assertEqual(fix_queue.part_of("deploy/panel/worker.js"), "panel")
        self.assertEqual(fix_queue.part_of("apps/hq/src/a.ts"), "hq")
        self.assertEqual(fix_queue.part_of("supabase/migrations/0102_x.sql"), "db")
        self.assertEqual(fix_queue.part_of("supabase/tests/0102_x.sql"), "main")
        self.assertEqual(fix_queue.part_of("scripts/audit/fix_queue.py"), "main")

    def test_live_db_old_files_and_known_missing(self):
        os.makedirs(os.path.join(self.root, "docs", "release"), exist_ok=True)
        with open(os.path.join(self.root, "docs", "release", "live-db.json"), "w", encoding="utf-8") as f:
            json.dump({"live_up_to": "0090", "not_live_known": {"0046": "x", "0102": "y"},
                       "migrations": {"0135": "proof"}, "functions": {}}, f)
        migs, fns = fix_queue.live_db(self.root)
        self.assertIn("0002", migs)
        self.assertIn("0135", migs)
        self.assertNotIn("0046", migs)
        self.assertNotIn("0102", migs)
        self.assertNotIn("0091", migs)

    def test_no_git_means_nothing_is_live(self):
        cards = fix_queue.load_cards(self.root)
        wh = fix_queue.card_where(self.root, [dict(c, status="waiting", files=["apps/mobile/src/a.ts"],
                                                   gates={"G4_build": {"done": True}, "G5_review": {"done": True},
                                                          "G6_proven": {"done": True}}, waits_for_him="")
                                              for c in cards if c["id"] == "R-6"])
        self.assertEqual(wh["R-6"][0], "release")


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

    def test_open_card_naming_a_family_in_sub_families_holds_it(self):
        # R-790 (2 Dec 2026): cards list families in "sub_families"; the list showed them free and helpers were sent.
        with open(os.path.join(self.root, "docs", "changes", "R-10.json"), "w", encoding="utf-8") as f:
            json.dump({"id": "R-10", "status": "active", "title": "Backups list their tables", "family": "backups (M04)",
                       "sub_families": ["Y-01"], "findings": [], "touches": ["none"]}, f)
        y1 = {x["key"]: x for x in fix_queue.build_queue(self.root)["items"]}["Y-01"]
        self.assertEqual([c["id"] for c in y1["cards"]], ["R-10"])
        self.assertEqual(y1["status"], "Doing")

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
        self.assertIn("## Next ", md)
        with open(os.path.join(sm, "IPHONE-CHECKLIST.md"), encoding="utf-8") as f:
            ios = f.read()
        for it in self.items:
            if it["iphone"] == "shared":
                self.assertNotIn("| " + it["title"] + " |", ios)
            else:
                self.assertIn(it["title"], ios)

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
        todo = [it for it in self.items if it["status"] == "To do"]
        for r, it in zip(mine, todo):
            self.assertTrue(r["task"].startswith(it["title"][:20]), (r["task"], it["title"]))
        a, b = text.index(fix_queue.START), text.index(fix_queue.END)
        self.assertNotIn(self.by_key["F22"]["title"][:30], text[a:b])  # in progress: not in "next"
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
