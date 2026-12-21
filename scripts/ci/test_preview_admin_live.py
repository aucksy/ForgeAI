"""Tests for preview_admin_live.py (hard rule preview-comes-with-admin-live, 21 Dec 2026)."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import preview_admin_live as m  # noqa: E402


class SortParts(unittest.TestCase):
    def test_panel_hq_and_database_parts_are_found(self):
        got = m.sort_parts([
            "apps/dashboard/src/crm/desk/AddMember.tsx", "deploy/panel/worker.js", "packages/words/index.ts",
            "apps/hq/src/App.tsx", "supabase/migrations/0165_desk_add.sql", "deploy/panel/migrations/0042_x.sql",
            "supabase/functions/notify/index.ts", "apps/mobile/src/screens/Join.tsx",
        ])
        self.assertEqual(got["panel"], ["apps/dashboard/src/crm/desk/AddMember.tsx", "deploy/panel/worker.js",
                                        "packages/words/index.ts"])
        self.assertEqual(got["hq"], ["apps/hq/src/App.tsx"])
        self.assertEqual(got["db"], ["deploy/panel/migrations/0042_x.sql", "supabase/functions/notify",
                                     "supabase/migrations/0165_desk_add.sql"])

    def test_tests_and_notes_never_need_a_deploy(self):
        got = m.sort_parts(["apps/dashboard/test/desk.test.ts", "deploy/panel/test/worker.test.mjs",
                            "apps/dashboard/src/a.spec.tsx", "deploy/panel/README.md", "supabase/tests/rls.sql",
                            "supabase/functions/notify/index.test.ts", "apps/mobile/src/x.ts"])
        self.assertEqual(got, {"panel": [], "hq": [], "db": []})


class Decide(unittest.TestCase):
    PARTS = {"panel": ["apps/dashboard/src/crm/desk/AddMember.tsx"], "hq": [], "db": []}

    def test_the_21_dec_case_panel_not_deployed_is_refused(self):
        # 1a + 1b test app: the desk "add member" code was on the branch, the newest panel deploy did not have it.
        stale = m.stale_files(self.PARTS["panel"], "deploy-panel-20261216T022245Z", "HEAD",
                              blob_of=lambda ref, f: "old" if ref.startswith("deploy-") else "new")
        lines = m.decide(self.PARTS, "deploy-panel-20261216T022245Z", None, stale, [], set())
        self.assertEqual(len(lines), 1)
        self.assertIn("panel part is not live", lines[0])
        self.assertIn("AddMember.tsx", lines[0])

    def test_panel_file_same_in_newest_deploy_passes(self):
        stale = m.stale_files(self.PARTS["panel"], "deploy-panel-x", "HEAD", blob_of=lambda ref, f: "same")
        self.assertEqual(m.decide(self.PARTS, "deploy-panel-x", None, stale, [], set()), [])

    def test_no_deploy_tag_at_all_is_refused(self):
        stale = m.stale_files(self.PARTS["panel"], None, "HEAD")
        lines = m.decide(self.PARTS, None, None, stale, [], set())
        self.assertIn("no deploy-panel-* tag", lines[0])

    def test_migration_not_in_the_ledger_is_refused_and_named(self):
        parts = {"panel": [], "hq": [], "db": ["supabase/migrations/0165_desk_add.sql"]}
        lines = m.decide(parts, None, None, [], [], {"supabase/migrations/0164_member_number_taken.sql"})
        self.assertEqual(len(lines), 1)
        self.assertIn("0165_desk_add.sql", lines[0])
        self.assertIn(m.LEDGER, lines[0])

    def test_migration_in_the_ledger_passes(self):
        parts = {"panel": [], "hq": [], "db": ["supabase/migrations/0165_desk_add.sql"]}
        led = m.ledger_names("# note\nsupabase/migrations/0165_desk_add.sql | live 2026-12-21 | owner yes\n")
        self.assertEqual(m.decide(parts, None, None, [], [], led), [])

    def test_only_the_newest_deploy_tag_counts(self):
        self.assertEqual(m.newest(["deploy-panel-20261216T022245Z", "deploy-panel-20261221T030626Z",
                                   "deploy-panel-20261216T021930Z"]), "deploy-panel-20261221T030626Z")
        self.assertIsNone(m.newest([]))

    def test_hq_part_checks_the_hq_tag(self):
        parts = {"panel": [], "hq": ["apps/hq/src/App.tsx"], "db": []}
        lines = m.decide(parts, "deploy-panel-x", "deploy-hq-y", [], ["apps/hq/src/App.tsx"], set())
        self.assertIn("HQ part is not live", lines[0])
        self.assertIn("deploy-hq-y", lines[0])


if __name__ == "__main__":
    unittest.main()
