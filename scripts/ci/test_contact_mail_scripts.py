"""python -m unittest discover -s scripts/ci -p test_contact_mail_scripts.py  (R-1196)

still works: sorting feedback. Emails to contact@mettleup.fit are rows of the same table (deploy/mail/worker.js). Only HQ shows,
closes and deletes them: scripts/feedback.py and scripts/feedback_inbox.py never show and never mark one. The panel's real
migrations in Python's SQLite; nothing is asked of Cloudflare.
"""
import contextlib
import glob
import io
import os
import sqlite3
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import feedback  # noqa: E402
import feedback_inbox  # noqa: E402

AT = "2026-12-24T05:00:00.000Z"


class ContactMail(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        for path in sorted(glob.glob(os.path.join(ROOT, "deploy", "panel", "migrations", "*.sql"))):
            with open(path, encoding="utf-8") as f:
                self.db.executescript(f.read())
        add = "INSERT INTO feedback (id, at, source, text, screen, status, ip_hash, input) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        self.db.execute(add, (1, AT, "member", "Love the app", "settings", "new", "h1", "typed"))
        self.db.execute(add, (2, AT, "email", "From: Asha\nSubject: Refund", "mail/contact", "mail", "mail:1", "person"))
        # Also when an email ever had the status of new feedback.
        self.db.execute(add, (3, AT, "email", "From: Ravi\nSubject: Offer", "mail/contact", "new", "mail:2", "person"))
        self.real = feedback.d1
        feedback.d1 = self.ask

    def tearDown(self):
        feedback.d1 = self.real
        self.db.close()

    def ask(self, sql):
        return [dict(r) for r in self.db.execute(sql).fetchall()]

    def run_script(self, *args):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            self.assertEqual(feedback.main(["feedback.py", *args]), 0)
        return out.getvalue()

    def status(self, row):
        return self.db.execute("SELECT status FROM feedback WHERE id = ?", (row,)).fetchone()[0]

    def test_still_works_sorting_feedback_shows_messages_and_never_an_email(self):
        for args in (("new",), ("all",), ("all", "10")):
            shown = self.run_script(*args)
            self.assertIn("Love the app", shown, args)
            self.assertIn("(1 message(s))", shown, args)
            self.assertNotRegex(shown, "Asha|Ravi", args)

    def test_still_works_sorting_feedback_marks_messages_and_never_an_email(self):
        self.run_script("mark", "1", "praise", "thanks")
        self.run_script("mark", "2", "done", "x")
        self.run_script("mark", "3", "spam", "x")
        self.assertEqual([self.status(i) for i in (1, 2, 3)], ["praise", "mail", "new"])

    def test_still_works_sorting_feedback_the_inbox_file_holds_no_email(self):
        self.assertEqual([r["id"] for r in self.ask(feedback_inbox.NEW_SQL)], [1])


if __name__ == "__main__":
    unittest.main()
