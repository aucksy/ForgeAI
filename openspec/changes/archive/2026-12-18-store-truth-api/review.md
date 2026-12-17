# Review: store-truth-api (goldfish-critic, extra high effort, 17 Dec 2026)

The critic read the change folder, store_truth.py, its tests, store-truth.yml, ci.yml's claims step, fix_queue.py,
owner_inbox_page.py, project-tracker tracker_page.py, store-truth.json, R-667.md, R-688.json and R-981.md (read-only).
Result: 2 A, 6 B, 5 C. Every A is fixed; the fixed plan was re-proved on main 21702262f (see "Checked").

| # | Sev | Find | Checked | Fix taken |
|---|---|---|---|---|
| 1 | A | Old copies of store_truth.py (every chat's checkout) would flip rows to Live from an api-only phone_live that Play's API set before Publish, and the new code never moves them back | True: tracker_page.py loads the helper from its checkout and pulls origin/main's file | phone_live is never Play's number on an api-only read: it stays the last page-proven version (capped at production); Play's number goes in phone_production_completed (design D1). Old copies move rows only on a proven version |
| 2 | A | fix_queue.py card_where calls a phone card Live from phone_live, so it would move on Play's API alone | True: live_refs reads phone_live | Same fix: phone_live stays proven, so fix_queue needs no change and stays honest; empty phone_live (the critic's suggestion) was rejected because the fix list would then count no phone part as Live |
| 3 | B | The claims check no longer catches Live before Publish | True for the first draft | "Released in" claims are checked against the proven version; hand moves use "Published in vX (...)" and are checked against Play's production (D4) |
| 4 | B | Hand moves have no owner, show only in the tracker console, and have no set words | True | Exact words in the held line and the claim line (D3); owner and routing: follow-up for the planning chat (design Risks) |
| 5 | B | phone_production_waiting changed meaning | True for the first draft | No longer: it stays "in production above phone_live, not proven" (D5) |
| 6 | B | A failed page fetch after page reads flip-flops between sources | True for the first draft | A fetch failure carries the proven version, so phone_live does not flip; should_commit ignores phone_live_proven_at (D2) |
| 7 | B | Proof commands: warning title not in raw logs; grep not in PowerShell; PyYAML needed | True | 3.1 reads phone_live_source from the committed file; tasks run in Git Bash; the YAML check is a grep plus the dispatched run |
| 8 | B | The card is never closed and the change never archived | True | Tasks 3.5 (card gates, status done) and 3.6 (archive on land/store-truth-api-archive); the same added to wait-guard |
| 9 | C | The system map entry store-truth.yml:16 would point at a blank line | True (the header grows) | Task 1.3 takes the line from `grep -n "^on:"` |
| 10 | C | "Phone and watch in production cause Varies with device" is not proven | True (the 10 Dec green read already had the watch in production) | Root cause and design say the cause is not proven; nothing promises the page rule comes back |
| 11 | C | Messages overclaim on api-only reads | True | Claim, back and held lines say "api only" and "proven on members"; the external tracker_page.py label stays (other repo, follow-up) |
| 12 | C | The edit script is not all or nothing | True | apply(): checks every edit first, refuses text already present, raises "STOP: ..."; a second run tested |
| 13 | C | No test for the waiting line, commit message, warning title, watch and admin rows | True | Tests added: summary waiting line, test_the_commit_line (the workflow now calls commit_line()), the warning title in ReadRun, test_watch_and_admin_rows_are_held_as_before |

## Checked (17 Dec 2026, scratch worktree of origin/main 21702262f)

- tests mode, the 3 new classes before the code: "FAILED (failures=9, errors=11)" (26 tests).
- code mode, `python -m unittest test_store_truth`: "Ran 62 tests ... OK"; no added line over 120 characters.
- store-truth.yml parses as YAML; its commit line printed "R-667: store read: Play production holds phone 0.85.0
  (api only; proven on members: 0.81.0)".
- A second run of a mode: "STOP: ... already in the file", nothing written.
