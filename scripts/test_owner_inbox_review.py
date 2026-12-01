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
                     "Pictures not added yet", 'id="rvnote', "Ready for release", "Waiting for your review"):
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
        self.assertIn('<details class="rvdone" id="rvdone">', html)  # reviewed + approved fold under one header
        self.assertIn('class="rvjump"', html)  # number buttons at the top
        self.assertIn('data-act="rvjump"', html)
        self.assertIn("Not reviewed yet:", html)
        self.assertIn("reviewed · tap to see the numbers", html)
        self.assertIn('if (act === "rvjump") { rvJump(n); return; }', html)
        self.assertIn("DATA.review.filter(rvPending).length", html)  # tab count = pending only

    def test_no_review_file_is_fine(self):
        html = oip.build(self.md, os.path.join(self.dir, "missing.json"))
        self.assertEqual(oip.page_data(html)["review"], [])


QUEUE = {
    "made": "2026-12-01",
    "items": [
        {"key": "A-01", "kind": "family", "severity": "S1", "surface": "phone", "state": "in progress"},
        {"key": "B-02", "kind": "family", "severity": "S2", "surface": "watch", "state": "to fix"},
        {"key": "B-03", "kind": "family", "severity": "S3", "surface": "admin", "state": "to fix"},
        {"key": "O-09", "kind": "owner", "severity": "", "surface": "phone", "state": "waits for answers"},
        {"key": "F300", "kind": "fix", "severity": "", "surface": "phone", "state": "to fix"},
    ],
    "closed": [{"key": "A-02", "why": "closed by card R-653"}, {"key": "O-07", "why": "closed by card R-700"}],
}
PLAN = {"counts": {"families": 4, "findings": 40}, "full": [{"id": "A-01"}, {"id": "A-02"}, {"id": "B-02"}, {"id": "B-03"}]}


class FixStatus(unittest.TestCase):
    """R-776 (owner, 1 Dec 2026): 'Overall fix status' at the very top of Release approval, counted at every build."""

    def setUp(self):
        self.dir = tempfile.mkdtemp()
        sm = os.path.join(self.dir, "docs", "system-map")
        os.makedirs(sm)
        json.dump(QUEUE, open(os.path.join(sm, "FIX-QUEUE.json"), "w", encoding="utf-8"))
        json.dump(PLAN, open(os.path.join(sm, "FIX-PLAN.json"), "w", encoding="utf-8"))
        self.md = os.path.join(self.dir, "inbox.md")
        open(self.md, "w", encoding="utf-8").write(INBOX_MD)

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
        self.assertLess(js.index("fixStatusHtml()"), js.index("rvnav"))

    def test_missing_fix_list_does_not_break_the_page(self):
        empty = tempfile.mkdtemp()
        self.assertEqual(oip.fix_status(empty), {})
        html = oip.build(self.md, os.path.join(self.dir, "missing.json"), empty)
        self.assertEqual(oip.page_data(html)["fixStatus"], {})
        self.assertIn("Not counted in this build", html)


if __name__ == "__main__":
    unittest.main()
