"""R-755 (owner, 30 Nov 2026): the tracker's "Review approval" tab. Run: python scripts/test_owner_inbox_review.py"""
import json
import os
import re
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import owner_inbox_page as oip  # noqa: E402

INBOX_MD = "# Owner inbox\n\n## Feature backlog\n\n## Claude's tasks\n"
REVIEW = {
    "items": [
        {"num": 24, "title": "iPhone app: decisions", "status": "Not reviewed yet", "reviewed": False, "ui": True, "imgs": [],
         "html": "<p>Item #12 text stays plain.</p>"},
        {"num": 14, "title": "Save message", "status": "Decided", "reviewed": True, "ui": True, "imgs": ["img/14-mock-save.jpg"],
         "html": '<figure><img src="img/14-mock-save.jpg" alt="mock"></figure>'},
    ],
    "order_html": "<p>Fix order.</p>",
    "approvals": {"14": {"comment": "Looks good", "ok": True, "at": "30 Nov, 22:00"}},
}


class ReviewTab(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.md = os.path.join(self.dir, "inbox.md")
        self.rv = os.path.join(self.dir, "review.json")
        open(self.md, "w", encoding="utf-8").write(INBOX_MD)
        json.dump(REVIEW, open(self.rv, "w", encoding="utf-8"))

    def page(self):
        return oip.build(self.md, self.rv)

    def test_sixth_tab_and_data(self):
        html = self.page()
        self.assertIn('data-f="review"', html)
        self.assertIn(">Release approval<", html)
        self.assertIn("repeat(6, minmax(0, 1fr))", html)
        data = oip.page_data(html)
        self.assertEqual([i["num"] for i in data["review"]], [24, 14])
        self.assertTrue(data["approvals"]["14"]["ok"])  # a saved approval survives a rebuild

    def test_buttons_and_honest_words(self):
        html = self.page()
        for want in ("Approve: ready for release", "Save comment", "Take back approval", "It does not release anything",
                     "Pictures not added yet", 'id="rvnote', "Approved", "Waiting for you"):
            self.assertIn(want, html, want)

    def test_old_page_styles_are_scoped(self):
        html = self.page()
        for rule in re.findall(r"^\.rvbody[^{]*\{", html, re.M):
            self.assertTrue(rule.startswith(".rvbody"), rule)
        self.assertNotIn("\n.pair {", html)  # the old page's bare class must not reach other tabs
        self.assertIn('pre, .rvbody")) return;', html)

    def test_absorb_writes_and_prints_approvals(self):
        html = self.page()
        data = oip.page_data(html)
        data["approvals"]["24"] = {"comment": "Fine", "ok": True, "at": "30 Nov, 23:00"}
        saved = re.sub(r"^const DATA = .*;$", lambda m: "const DATA = " + json.dumps(data) + ";", html, count=1, flags=re.M)
        changed = oip.absorb_review(oip.page_data(saved), self.rv)
        self.assertEqual(list(changed), ["24"])
        again = json.load(open(self.rv, encoding="utf-8"))
        self.assertTrue(again["approvals"]["24"]["ok"])
        self.assertTrue(again["approvals"]["14"]["ok"])
        self.assertEqual(oip.absorb_review(oip.page_data(saved), self.rv), {})  # second absorb: nothing new

    def test_pending_open_reviewed_folded_and_jump_buttons(self):
        # Owner, 30 Nov 2026: "Whatever was already reviewed and approved is collapsed and whatever is pending is
        # not and I have buttons at the top to go through it."
        html = self.page()
        self.assertIn("function rvPending(it)", html)
        self.assertIn("!it.reviewed && !(DATA.approvals[it.num] || {}).ok", html)
        self.assertIn('(open ? " open" : "")', html)  # pending cards render open
        self.assertIn('<details class="rvdone" id="rvdone">', html)  # approved on the page fold under one header
        self.assertIn('class="rvjump"', html)  # number buttons at the top
        self.assertIn('data-act="rvjump"', html)
        self.assertIn("wait.map(btn)", html)  # R-889: only waiting or commented cards get a number
        self.assertIn('if (act === "rvjump") { rvJump(n); return; }', html)
        self.assertIn("DATA.review.filter(rvPending).length", html)  # tab count = pending only

    def test_approve_note_has_undo(self):
        # Owner, 1 Dec 2026: "Can you add an undo button on the toast notification" (after a mistaken Approve).
        html = self.page()
        self.assertIn('id="toastundo"', html)
        self.assertIn("function toast(text, undoN)", html)
        self.assertIn('ok === true ? n : 0', html)  # only Approve carries Undo
        self.assertIn('rvTap(undoN, false)', html[html.index("function toast("):html.index("async function save(")])
        self.assertIn("8000", html)

    def test_every_card_reads_before_problem_fix(self):
        # R-778, owner 1 Dec 2026: "I want to see how it was before, then what is the problem with that, and then
        # what you are implementing or implemented to fix it ... make it all consistent".
        html = self.page()
        self.assertIn(".rvbody dl.rvbpf { margin: 0; display: flex; flex-direction: column", html)  # beats the old 2-column dl grid
        for want in ("Before", "The problem", "The fix", "Details and proof", 'class="rvbpf"', "it.before", "it.problem", "it.fix"):
            self.assertIn(want, html, want)

    def test_card_parts_in_the_owners_order(self):
        # R-889, owner 4 Dec 2026: one card = one problem: Before / The problem / The fix / Pictures / Decisions I made /
        # Serious things the checks found / Needs your yes. A decision is never a card of its own (no it.labels).
        html = self.page()
        js = html[html.rindex("function reviewCard(it)"):html.rindex("function rvPending(it)")]
        order = ['part("Before"', 'part("The problem"', 'part("The fix"', 'part("Pictures"', 'part("Decisions I made"',
                 'part("Serious things the checks found"', 'part("Needs your yes"']
        at = [js.index(o) for o in order]
        self.assertEqual(at, sorted(at))
        self.assertNotIn("it.labels", html)
        for k in ("esc(x.text)", "esc(x)", "esc(it.needs_yes)", "esc(it.title)"):  # new parts are plain text
            self.assertIn(k, js)

    def test_only_the_status_table_sits_above_the_jump_row(self):
        # R-889, owner 4 Dec 2026: "you started adding stuff on top of the table that is supposed to be on the top",
        # then "The overall fixed status table goes at the very top and then comes all those numbered buttons".
        # Order: title, overall fix status table, jump-number row, cards. Nothing else above the row.
        html = self.page()
        self.assertNotIn("reviewGroups", html)
        self.assertNotIn("rvGroupHtml", html)
        js = html[html.rindex("function reviewHtml()"):html.rindex("function fxListHtml(")]
        nav = js.index("rvnav")
        table = js.index("fixStatusHtml()")
        self.assertLess(js.index("tabhead"), table)
        self.assertLess(table, nav)
        for later in ("reviewCard", "DATA.reviewOrder", "DATA.reviewArchive.map"):
            self.assertLess(nav, js.index(later), later)
        self.assertEqual(js[:nav].count("out +="), 2)  # the title, the table, then the row itself
        self.assertEqual(js.count("fixStatusHtml()"), 1)  # the table shows once

    def test_archive_is_listed_closed_at_the_bottom(self):
        json.dump({"items": [{"num": 3, "title": "Old <b>one</b>", "archived": "4 Dec 2026, you reviewed it"}]},
                  open(os.path.join(self.dir, "review-approval-archive.json"), "w", encoding="utf-8"))
        data = oip.page_data(self.page())
        self.assertEqual(data["reviewArchive"], [{"num": 3, "title": "Old <b>one</b>", "why": "4 Dec 2026, you reviewed it"}])
        self.assertIn('id="rvarch"', self.page())

    def test_real_review_file_has_all_three_parts(self):
        # The family check: no item in the real file may lack a part, so later chats keep the same shape.
        real = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "docs", "review-approval.json")
        if not os.path.exists(real):
            self.skipTest("review file not in this checkout")
        for it in json.load(open(real, encoding="utf-8"))["items"]:
            for k in ("before", "problem", "fix"):
                self.assertTrue(str(it.get(k, "")).strip(), "item %s has no %s" % (it["num"], k))

    def test_real_review_file_is_one_card_per_problem(self):
        # R-889: no groups block, no bare-decision card, nothing he already reviewed; the archive keeps the history.
        here = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "docs")
        real, arch = os.path.join(here, "review-approval.json"), os.path.join(here, "review-approval-archive.json")
        if not os.path.exists(real):
            self.skipTest("review file not in this checkout")
        rv = json.load(open(real, encoding="utf-8"))
        self.assertNotIn("groups", rv)
        for it in rv["items"]:
            self.assertFalse(it.get("reviewed"), it["num"])
            self.assertNotIn("labels", it)
            self.assertFalse(re.match(r"(Claude decided|You decided|DECISION)", it["title"]), it["title"])
        if os.path.exists(arch):
            old = json.load(open(arch, encoding="utf-8"))["items"]
            self.assertTrue(all(a.get("archived") for a in old))
            self.assertFalse({a["num"] for a in old} & {it["num"] for it in rv["items"]})

    def test_jump_buttons_show_his_state(self):
        # R-778: approved = plain, commented = a different colour, not touched = orange.
        html = self.page()
        self.assertIn(".rvjump button.said", html)
        self.assertIn('.comment ? "said" : "wait"', html)  # one number per card still waiting or commented
        self.assertIn(".rvjump button.ok { color: var(--muted)", html)
        self.assertIn("Blue = you commented", html)
        self.assertNotIn("Green = reviewed", html)

    def test_claude_reply_shows_under_his_comment_escaped(self):
        html = self.page()
        self.assertIn('class="rvreply"', html)
        self.assertIn("Claude's reply", html)
        self.assertIn("esc(it.reply.text)", html)

    def test_page_script_compiles(self):
        # R-778: one stray quote mark once broke the whole page. node --check catches it in a second.
        import shutil
        import subprocess
        node = shutil.which("node")
        if not node:
            self.skipTest("node not installed")
        js = max(re.findall(r"<script>(.*?)</script>", self.page(), re.S), key=len)
        path = os.path.join(self.dir, "page.js")
        open(path, "w", encoding="utf-8").write(js)
        run = subprocess.run([node, "--check", path], capture_output=True, text=True)
        self.assertEqual(run.returncode, 0, run.stderr[:400])

    def test_no_review_file_is_fine(self):
        html = oip.build(self.md, os.path.join(self.dir, "missing.json"))
        self.assertEqual(oip.page_data(html)["review"], [])


QUEUE = {
    "made": "2026-12-01",
    "items": [
        {"key": "A-01", "kind": "family", "severity": "S1", "surface": "phone", "state": "in progress", "title": "Privacy notice gap"},
        {"key": "B-02", "kind": "family", "severity": "S2", "surface": "watch", "state": "to fix", "title": "Watch loses sets"},
        {"key": "B-03", "kind": "family", "severity": "S3", "surface": "admin", "screen": "hq", "state": "to fix", "title": "HQ table"},
        {"key": "O-09", "kind": "owner", "severity": "", "surface": "phone", "state": "waits for answers", "title": "Rest bar <b>"},
        {"key": "F300", "kind": "fix", "severity": "", "surface": "phone", "state": "to fix", "title": "Plank alert"},
    ],
    "closed": [{"key": "A-02", "why": "closed by card R-653"}, {"key": "O-07", "why": "closed by card R-700"},
               {"key": "O-34", "why": "his list says: Not MettleUp"}],
}
PLAN = {"counts": {"families": 4, "findings": 40}, "full": [{"id": "A-01"}, {"id": "A-02"}, {"id": "B-02"}, {"id": "B-03"}],
        "groups": [{"id": "A-01", "surface": "phone", "worst": "S1", "cause": "Privacy notice gap"},
                   {"id": "A-02", "surface": "panel", "worst": "S2", "cause": "Panel shows the wrong dues"},
                   {"id": "B-02", "surface": "watch", "worst": "S2", "cause": "Watch loses sets"},
                   {"id": "B-03", "surface": "hq", "worst": "S3", "cause": "HQ table"}]}
FIX_INBOX = INBOX_MD + "\n| F250 Active workout row | Planned | O-07 is named here, not a title |\n"
FIX_OBS = "| O-07 | Watch | Rest timer stops when the phone locks | Done 30 Nov |\n| O-34 | - | Another app | Not MettleUp |\n"


class FixStatus(unittest.TestCase):
    """R-776 (owner, 1 Dec 2026): 'Overall fix status' at the very top of Release approval, counted at every build."""

    def setUp(self):
        self.dir = tempfile.mkdtemp()
        sm = os.path.join(self.dir, "docs", "system-map")
        os.makedirs(sm)
        json.dump(QUEUE, open(os.path.join(sm, "FIX-QUEUE.json"), "w", encoding="utf-8"))
        json.dump(PLAN, open(os.path.join(sm, "FIX-PLAN.json"), "w", encoding="utf-8"))
        self.md = os.path.join(self.dir, "inbox.md")
        open(self.md, "w", encoding="utf-8").write(FIX_INBOX)
        open(os.path.join(self.dir, "docs", "OWNER-OBSERVATIONS.md"), "w", encoding="utf-8").write(FIX_OBS)

    def test_counts_come_from_the_fix_list(self):
        fs = oip.fix_status(self.dir)
        self.assertEqual(fs["made"], "2026-12-01")
        self.assertEqual((fs["findings"], fs["families"]), (40, 4))
        self.assertEqual(fs["fam"], {"fixed": 1, "doing": 1, "waiting": 0, "todo": 2})
        self.assertEqual(fs["other"], {"fixed": 1, "doing": 0, "waiting": 1, "todo": 1})
        self.assertEqual((fs["s1"], fs["s2"]), (1, 1))
        self.assertEqual(fs["phone"], {"doing": 1, "waiting": 1, "todo": 1})
        self.assertEqual(fs["watch"], {"doing": 0, "waiting": 0, "todo": 1})

    def test_section_sits_above_the_review_list(self):
        html = oip.build(self.md, os.path.join(self.dir, "missing.json"), self.dir)
        self.assertEqual(oip.page_data(html)["fixStatus"]["fam"]["fixed"], 1)
        self.assertIn("Overall fix status", html)
        js = html[html.index("function reviewHtml()"):]
        self.assertLess(js.index("fixStatusHtml()"), js.index("rvnav"))  # owner 4 Dec: table first, then the jump row

    def test_by_part_and_by_seriousness(self):
        # Owner, 1 Dec 2026: "the category of the issues whether it's phone, watch app, admin panel, website,
        # headquarters ... serious type of issues". HQ is split from the admin panel; a closed group takes its part
        # and grade from the plan; his closed finds take their words from the inbox.
        fs = oip.fix_status(self.dir, self.md)
        z = {"fixed": 0, "doing": 0, "waiting": 0, "todo": 0}
        self.assertEqual(fs["surf"]["phone"], {"fixed": 0, "doing": 1, "waiting": 1, "todo": 1})
        self.assertEqual(fs["surf"]["watch"], dict(z, fixed=1, todo=1))  # O-07's area says Watch
        self.assertEqual(fs["surf"]["admin"], dict(z, fixed=1))
        self.assertEqual(fs["surf"]["hq"], dict(z, todo=1))
        self.assertEqual(fs["surf"]["web"], z)
        self.assertEqual(fs["sev"]["S1"], dict(z, doing=1))
        self.assertEqual(fs["sev"]["S2"], dict(z, fixed=1, todo=1))
        self.assertEqual(fs["sev"]["S3"], dict(z, todo=1))
        self.assertEqual(fs["sev"]["none"], {"fixed": 1, "doing": 0, "waiting": 1, "todo": 1})
        rows = {i["k"]: i for i in fs["items"]}
        self.assertEqual(len(rows), 7)
        self.assertEqual(rows["A-02"], {"k": "A-02", "t": "Panel shows the wrong dues", "s": "admin", "v": "S2", "st": "fixed"})
        self.assertEqual(rows["O-07"]["t"], "Rest timer stops when the phone locks")
        self.assertEqual(rows["O-07"]["st"], "fixed")
        self.assertNotIn("O-34", rows)  # "Not MettleUp" was never a fix
        self.assertEqual(fs["other"]["fixed"], 1)

    def test_numbers_are_links_to_the_list_below(self):
        html = oip.build(self.md, os.path.join(self.dir, "missing.json"), self.dir)
        for want in ('data-act="fxshow"', 'id="fxlist"', "Serious problems (S1 and S2)", "By part of the product",
                     "By how serious", "Headquarters (HQ)", "Website", "Watch app", "Gym admin panel",
                     'if (act === "fxshow") { fxShow(b.dataset.q); return; }'):
            self.assertIn(want, html, want)
        js = html[html.index("function reviewHtml()"):html.index("function fxListHtml(")]
        self.assertLess(js.index("rvorder"), js.rindex("fxListHtml("))  # the list sits low on the page
        self.assertIn("esc(i.t ||", html)  # titles are escaped
        # Owner, 1 Dec 2026: "we do not need the first table ... we have the same categories for the other two tables".
        self.assertNotIn('<th scope="col">Audit problem groups</th>', html)
        self.assertNotIn("Waiting for your answer", html)
        # Owner, 1 Dec 2026: numbers must line up; a 0 sits in the same centred box as a tappable number.
        self.assertIn('<span class="fx0">0</span>', html)
        self.assertIn(".fixtab { table-layout: fixed; }", html)

    def test_missing_fix_list_does_not_break_the_page(self):
        empty = tempfile.mkdtemp()
        self.assertEqual(oip.fix_status(empty), {})
        html = oip.build(self.md, os.path.join(self.dir, "missing.json"), empty)
        self.assertEqual(oip.page_data(html)["fixStatus"], {})
        self.assertIn("Not counted in this build", html)


if __name__ == "__main__":
    unittest.main()
